import os
import sys
import shutil
import uuid
import re
import asyncio
import json
import logging
import traceback
import subprocess
import urllib.parse
import base64
import httpx
import time
import threading
from datetime import datetime
from pathlib import Path
from typing import List, Optional
from pydantic import BaseModel

from fastapi import FastAPI, UploadFile, File, Form, HTTPException, BackgroundTasks, Body
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, PlainTextResponse, HTMLResponse
from fastapi.staticfiles import StaticFiles

from .config import (
    BASE_DIR, STORAGE_DIR, UPLOADS_DIR, AUDIO_CACHE_DIR, EXPORTS_DIR,
    FFMPEG_PATH, FFPROBE_PATH, SUBPROCESS_FLAGS, APP_LOG_PATH
)
from .models.subtitle import (
    SubtitleItem,
    SubtitleProject,
    TTSGenerateItemRequest,
    TTSBatchRequest,
    AutoSpeedFitRequest,
    TranslationRequest,
    DubFitRequest,
    VideoBurnRequest,
    STTRequest,
    VocalSeparationRequest,
    VideoConcatRequest,
    VideoSplitRequest,
    VideoSplitSegment,
    VideoSpeedRequest,
    VideoMirrorRequest,
    VideoHardsubOcrRequest,
    OcrPreviewFrameRequest
)
from .services.subtitle_parser import (
    parse_subtitles_auto,
    export_srt,
    export_vtt,
    export_ass,
    auto_fix_overlaps
)
from .services.tts_engine import (
    get_all_voices,
    generate_speech_for_text,
    generate_batch_tts,
    auto_speed_fit_batch,
    is_mms_khmer_available
)
from .services.translator import (
    translate_batch_gemini,
    translate_batch_google_free,
    translate_batch_nllb_offline,
    polish_dub_fit_batch,
    is_nllb_available
)
from .services.whisper_stt import transcribe_video_whisper
from .services.vocal_separator import separate_audio_vocals
from .services.ffmpeg_runner import probe_video, render_and_burn_video, get_render_progress, concat_videos, split_video, render_speed_video, render_mirror_video, resolve_video_file
from .services.image_generator import (
    generate_ai_cover_image,
    suggest_khmer_titles,
    extract_and_translate_poster_title,
    enhance_prompt_for_image,
    analyze_poster_vision
)
from .services.video_ocr import (
    preview_ocr_frame,
    start_hardsub_ocr_task,
    get_ocr_job_status,
    cancel_ocr_job
)

app = FastAPI(
    title="mk_subtitle API",
    description="Studio backend for Subtitle Parsing, Whisper STT, AI Translation, Edge-TTS Dubbing & Video Hard-sub Burning",
    version="1.0.0"
)

# Persistent error log for the --windowed desktop .exe (stdout is not visible there).
logger = logging.getLogger("mk_subtitle")
if not logger.handlers:
    try:
        from logging.handlers import RotatingFileHandler
        _log_handler = RotatingFileHandler(
            APP_LOG_PATH, maxBytes=2 * 1024 * 1024, backupCount=3, encoding="utf-8"
        )
        _log_handler.setFormatter(logging.Formatter(
            "%(asctime)s | %(levelname)s | %(name)s | %(message)s"
        ))
        logger.addHandler(_log_handler)
        logger.setLevel(logging.INFO)
        logger.propagate = False
    except Exception:
        pass


def log_backend_error(context: str, exc: Exception):
    """Logs full tracebacks so user-reported errors can be diagnosed from storage/logs/app.log."""
    try:
        logger.error("%s: %s\n%s", context, exc, traceback.format_exc())
    except Exception:
        pass
    print(f"{context}: {exc}")

# Enable CORS for frontend development
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def disable_html_cache_middleware(request, call_next):
    response = await call_next(request)
    if request.url.path in ("/", "/index.html"):
        response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
        response.headers["Pragma"] = "no-cache"
    return response

@app.get("/api/status")
async def get_system_status():
    return {
        "status": "ready",
        "app": "mk_subtitle",
        "ffmpeg": FFMPEG_PATH,
        "ffprobe": FFPROBE_PATH,
        "gpu_amf_available": True,
        "features": {
            "whisper_stt": True,
            "edge_tts": True,
            "gemini_translation": True,
            "google_free_translation": True,
            "amf_hardware_render": True
        }
    }

# ==================== Video & Audio Endpoints ====================

def _save_upload_file_fast(upload_file, dest: Path):
    """High-speed buffered disk writer (4MB buffer) to avoid Windows 64KB I/O throttling"""
    with open(dest, "wb") as buffer:
        shutil.copyfileobj(upload_file.file, buffer, length=4 * 1024 * 1024)

def _remux_for_web_fast(src: Path, dst: Path) -> bool:
    """Remuxes non-MP4 / non-AAC containers using FFmpeg stream copy in background thread"""
    try:
        remux_cmd = [
            str(FFMPEG_PATH), "-y",
            "-i", str(src),
            "-c:v", "copy",
            "-c:a", "aac", "-b:a", "192k",
            "-movflags", "+faststart",
            str(dst)
        ]
        p = subprocess.run(remux_cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, creationflags=SUBPROCESS_FLAGS, timeout=45)
        return p.returncode == 0 and dst.exists() and dst.stat().st_size > 1000
    except Exception as ex:
        print(f"Web remux note: {ex}")
        return False

@app.post("/api/upload/video")
async def upload_video(file: Optional[UploadFile] = File(None), local_path: Optional[str] = Form(None)):
    from .services.whisper_stt import register_media_path

    if local_path and Path(local_path).is_file() and Path(local_path).exists():
        local_p = Path(local_path)
        raw_filename = local_p.name
        ext = local_p.suffix
        raw_stem = local_p.stem
    elif file and file.filename:
        raw_filename = file.filename
        ext = Path(raw_filename).suffix
        raw_stem = Path(raw_filename).stem
    else:
        raise HTTPException(status_code=400, detail="No video file or valid local path provided")

    # Sanitize stem for safe filename embedding
    safe_stem = re.sub(r'[^a-zA-Z0-9_\u4e00-\u9fff\u1780-\u17ff-]', '_', raw_stem)[:40]
    unique_name = f"vid_{uuid.uuid4().hex[:6]}_{safe_stem}{ext}"
    dest_path = UPLOADS_DIR / unique_name

    # If valid local disk path provided, copy directly via OS kernel without slow HTTP memory buffering
    if local_path and Path(local_path).is_file() and Path(local_path).exists():
        register_media_path(str(local_p))
        await asyncio.to_thread(shutil.copy2, str(local_p), str(dest_path))
    elif file:
        await asyncio.to_thread(_save_upload_file_fast, file, dest_path)

    register_media_path(str(dest_path))
    metadata = await asyncio.to_thread(probe_video, dest_path)

    # Universal VLC-like web compatibility:
    # If container is not MP4 (e.g. MKV, AVI, TS, FLV) or audio codec is not natively playable in Chromium (AC3, DTS, etc.)
    # create a fast remuxed MP4 (using -c:v copy which is near-instant, only converting audio to AAC)
    web_playable_name = unique_name
    ext_lower = ext.lower()
    audio_codec = (metadata.get("audio_codec") or "").lower()
    needs_remux = ext_lower in [".mkv", ".avi", ".ts", ".flv", ".wmv", ".webm", ".mov"] or audio_codec in ["ac3", "eac3", "dts", "dca", "truehd"]

    if needs_remux:
        web_name = f"web_{Path(unique_name).stem}.mp4"
        web_path = UPLOADS_DIR / web_name
        remux_ok = await asyncio.to_thread(_remux_for_web_fast, dest_path, web_path)
        if remux_ok:
            web_playable_name = web_name
            register_media_path(str(web_path))

    return {
        "filename": unique_name,
        "url": f"/api/video/{web_playable_name}",
        "name": raw_filename,
        "metadata": metadata
    }

@app.post("/api/upload/bgm")
async def upload_bgm(file: UploadFile = File(...)):
    ext = Path(file.filename or "bgm.mp3").suffix
    unique_name = f"bgm_{uuid.uuid4().hex[:8]}{ext}"
    dest_path = AUDIO_CACHE_DIR / unique_name

    with open(dest_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    return {
        "filename": unique_name,
        "url": f"/api/audio/{unique_name}",
        "name": file.filename
    }

@app.post("/api/upload/logo")
async def upload_logo(file: UploadFile = File(...)):
    ext = Path(file.filename or "logo.png").suffix.lower()
    if ext not in [".png", ".jpg", ".jpeg", ".webp", ".svg"]:
        ext = ".png"
    unique_name = f"custom_logo_{uuid.uuid4().hex[:8]}{ext}"
    dest_path = UPLOADS_DIR / unique_name

    with open(dest_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    return {
        "status": "success",
        "filename": unique_name,
        "url": f"/api/assets/{unique_name}",
        "name": file.filename
    }

@app.get("/api/assets/{filename}")
async def serve_asset(filename: str):
    from .config import BASE_DIR
    for d in [BASE_DIR / "assets", UPLOADS_DIR]:
        path = d / filename
        if path.exists() and path.is_file():
            ext = path.suffix.lower()
            media = "image/png" if ext == ".png" else "image/jpeg" if ext in [".jpg", ".jpeg"] else "image/webp" if ext == ".webp" else "application/octet-stream"
            return FileResponse(path, media_type=media)
    raise HTTPException(status_code=404, detail="Asset not found")

@app.get("/api/video/{filename}")
async def serve_video(filename: str):
    path = UPLOADS_DIR / filename
    if not path.exists():
        raise HTTPException(status_code=404, detail="Video not found")
    ext = path.suffix.lower()
    media_type = "video/mp4"
    if ext in [".png", ".jpg", ".jpeg", ".webp"]:
        media_type = f"image/{ext.replace('.', '')}"
    return FileResponse(path, media_type=media_type)

@app.get("/api/audio/{filename}")
async def serve_audio(filename: str):
    path = AUDIO_CACHE_DIR / filename
    if not path.exists():
        raise HTTPException(status_code=404, detail="Audio file not found")
    return FileResponse(path, media_type="audio/mpeg")

def _safe_remove(path: Path):
    try:
        if path.exists():
            path.unlink()
            print(f"Purged temporary file: {path.name}")
    except Exception as e:
        print(f"Error removing {path}: {e}")

@app.get("/api/exports/list")
async def list_exports():
    """Lists rendered video files available in storage/exports"""
    files = []
    valid_exts = {".mp4", ".mkv", ".mov", ".ts", ".webm"}
    for f in sorted(EXPORTS_DIR.glob("*"), key=lambda x: x.stat().st_mtime, reverse=True):
        if f.is_file() and not f.name.startswith(".gitkeep") and f.suffix.lower() in valid_exts:
            size_mb = round(f.stat().st_size / (1024 * 1024), 2)
            files.append({
                "name": f.name,
                "filename": f.name,
                "size_mb": size_mb,
                "url": f"/api/exports/{urllib.parse.quote(f.name)}"
            })
    return {"files": files}

@app.get("/api/exports/{filename}")
async def download_export(
    filename: str,
    delete_after: bool = False,
    background_tasks: BackgroundTasks = None
):
    unquoted = urllib.parse.unquote(filename)
    path = EXPORTS_DIR / unquoted
    if not path.exists():
        path = EXPORTS_DIR / filename
    if not path.exists():
        raise HTTPException(status_code=404, detail="Exported file not found")

    if delete_after and background_tasks:
        background_tasks.add_task(_safe_remove, path)

    return FileResponse(
        path,
        filename=path.name,
        media_type="application/octet-stream",
        headers={"Content-Disposition": f'attachment; filename="{urllib.parse.quote(path.name)}"'}
    )

@app.post("/api/exports/open-folder")
async def open_exports_folder_endpoint():
    """Opens the exports directory in Windows File Explorer"""
    try:
        if sys.platform == "win32":
            subprocess.Popen(["explorer.exe", str(EXPORTS_DIR)], creationflags=SUBPROCESS_FLAGS)
            return {"status": "success", "path": str(EXPORTS_DIR)}
        return {"status": "unsupported"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

class SaveFileRequest(BaseModel):
    data_url: Optional[str] = None
    source_url: Optional[str] = None
    content: Optional[str] = None
    filename: str
    open_folder: bool = False

@app.post("/api/save-file")
async def save_file_endpoint(req: SaveFileRequest):
    """
    Saves a file (image, video, or subtitles) directly to the user's Windows Downloads folder.
    Guarantees download functionality in both standalone desktop (PyWebView) and web browsers.
    """
    try:
        downloads_dir = Path.home() / "Downloads"
        downloads_dir.mkdir(parents=True, exist_ok=True)

        clean_name = Path(req.filename).name
        target_path = downloads_dir / clean_name

        # 1. Base64 Data URL (e.g. Canvas image export from ThumbnailStudio)
        if req.data_url and "base64," in req.data_url:
            _, b64_str = req.data_url.split("base64,", 1)
            raw_bytes = base64.b64decode(b64_str)
            target_path.write_bytes(raw_bytes)
            try:
                (EXPORTS_DIR / clean_name).write_bytes(raw_bytes)
            except Exception:
                pass

        # 2. Source URL (e.g. rendered video from /api/exports/xxx.mp4)
        elif req.source_url:
            unquoted = urllib.parse.unquote(req.source_url)
            source_name = Path(unquoted.replace("/api/exports/", "").replace("/api/video/", "").replace("/api/audio/", "")).name

            source_path = EXPORTS_DIR / source_name
            if not source_path.exists():
                source_path = UPLOADS_DIR / source_name
            if not source_path.exists():
                from .services.whisper_stt import resolve_media_file
                try:
                    source_path = resolve_media_file(source_name)
                except Exception:
                    pass

            if source_path and source_path.exists():
                shutil.copy2(str(source_path), str(target_path))
            else:
                raise HTTPException(status_code=404, detail=f"Source video file not found: {source_name}")

        # 3. Text content (e.g. Subtitles SRT)
        elif req.content is not None:
            target_path.write_text(req.content, encoding="utf-8")

        else:
            raise HTTPException(status_code=400, detail="Missing data_url, source_url, or content")

        if req.open_folder and sys.platform == "win32":
            subprocess.Popen(["explorer.exe", f"/select,{str(target_path)}"], creationflags=SUBPROCESS_FLAGS)

        return {
            "status": "success",
            "filename": target_path.name,
            "filepath": str(target_path),
            "directory": str(downloads_dir)
        }
    except Exception as e:
        print(f"Save file error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/open-file-location")
async def open_file_location_endpoint(req: dict):
    """Opens Windows Explorer highlighting a specific file in Downloads or Exports"""
    try:
        filepath = req.get("filepath")
        filename = req.get("filename")
        target = None
        if filepath and Path(filepath).exists():
            target = Path(filepath)
        elif filename:
            for d in [Path.home() / "Downloads", EXPORTS_DIR, UPLOADS_DIR]:
                candidate = d / filename
                if candidate.exists():
                    target = candidate
                    break

        if target and target.exists() and sys.platform == "win32":
            subprocess.Popen(["explorer.exe", f"/select,{str(target)}"], creationflags=SUBPROCESS_FLAGS)
            return {"status": "success", "filepath": str(target)}

        if sys.platform == "win32":
            subprocess.Popen(["explorer.exe", str(EXPORTS_DIR)], creationflags=SUBPROCESS_FLAGS)
            return {"status": "fallback_directory", "directory": str(EXPORTS_DIR)}

        return {"status": "unsupported"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# ==================== Storage Management & Purging ====================

@app.get("/api/storage/usage")
async def get_storage_usage():
    def get_dir_stats(directory: Path):
        files = [f for f in directory.glob("*") if f.is_file() and not f.name.startswith(".gitkeep")]
        size_bytes = sum(f.stat().st_size for f in files)
        return {
            "count": len(files),
            "size_bytes": size_bytes,
            "size_mb": round(size_bytes / (1024 * 1024), 2)
        }

    uploads = get_dir_stats(UPLOADS_DIR)
    audio_cache = get_dir_stats(AUDIO_CACHE_DIR)
    exports = get_dir_stats(EXPORTS_DIR)
    total_bytes = uploads["size_bytes"] + audio_cache["size_bytes"] + exports["size_bytes"]

    return {
        "uploads": uploads,
        "audio_cache": audio_cache,
        "exports": exports,
        "total_mb": round(total_bytes / (1024 * 1024), 2)
    }

@app.post("/api/storage/clean")
async def clean_storage(
    clean_audio_cache: bool = True,
    clean_exports: bool = True,
    clean_uploads: bool = False
):
    deleted_count = 0
    freed_bytes = 0

    dirs_to_clean = []
    if clean_audio_cache:
        dirs_to_clean.append(AUDIO_CACHE_DIR)
    if clean_exports:
        dirs_to_clean.append(EXPORTS_DIR)
    if clean_uploads:
        dirs_to_clean.append(UPLOADS_DIR)

    for d in dirs_to_clean:
        for f in d.glob("*"):
            if f.is_file() and not f.name.startswith(".gitkeep"):
                try:
                    freed_bytes += f.stat().st_size
                    f.unlink()
                    deleted_count += 1
                except Exception as e:
                    print(f"Could not delete {f}: {e}")

    return {
        "status": "success",
        "deleted_count": deleted_count,
        "freed_mb": round(freed_bytes / (1024 * 1024), 2)
    }

# ==================== Subtitle Parsing & Editing ====================

@app.post("/api/upload/subtitles")
async def upload_subtitles(file: UploadFile = File(...)):
    raw_content = await file.read()
    # Decode with utf-8, fallback to utf-8-sig or latin-1
    try:
        content_str = raw_content.decode("utf-8")
    except UnicodeDecodeError:
        try:
            content_str = raw_content.decode("utf-8-sig")
        except UnicodeDecodeError:
            content_str = raw_content.decode("latin-1")

    items = parse_subtitles_auto(content_str)
    return {
        "filename": file.filename,
        "total_items": len(items),
        "items": items
    }

@app.post("/api/subtitles/export")
async def export_subtitles(
    items: List[SubtitleItem] = Body(...),
    format: str = "srt",
    use_translation: bool = False
):
    fmt = format.lower()
    if fmt == "vtt":
        text = export_vtt(items, use_translated=use_translation)
        return PlainTextResponse(text, media_type="text/vtt")
    elif fmt == "ass":
        text = export_ass(items, use_translated=use_translation)
        return PlainTextResponse(text, media_type="text/plain")
    else:
        text = export_srt(items, use_translated=use_translation)
        return PlainTextResponse(text, media_type="text/plain")

@app.post("/api/subtitles/fix-overlaps")
async def fix_sub_overlaps(items: List[SubtitleItem] = Body(...)):
    fixed = auto_fix_overlaps(items)
    return {"items": fixed}

# ==================== Speech-to-Text (Whisper) ====================

@app.post("/api/transcribe")
async def transcribe_audio(req: STTRequest):
    try:
        items, detected_lang = await transcribe_video_whisper(
            video_filename=req.video_filename,
            model_size=req.model_size,
            language=req.language,
            engine=getattr(req, "engine", "faster-whisper") or "faster-whisper",
            vad_filter=getattr(req, "vad_filter", False),
            start_time=getattr(req, "start_time", None),
            end_time=getattr(req, "end_time", None)
        )
        
        # If auto-translate to Khmer is requested, translate batch
        if req.auto_translate_to_khmer and items:
            try:
                items = await translate_batch_google_free(
                    items=items,
                    source_lang="auto",
                    target_lang="km"
                )
            except Exception as e:
                print(f"Auto-translate after Whisper notice: {e}")

        return {
            "items": items,
            "total": len(items),
            "detected_language": detected_lang
        }
    except Exception as e:
        log_backend_error("Whisper transcription error", e)
        raise HTTPException(status_code=500, detail=str(e))

# ==================== Video Hardsub OCR Extractor ====================

@app.post("/api/video/ocr-preview-frame")
async def ocr_preview_frame_endpoint(req: OcrPreviewFrameRequest):
    """Captures video frame at current_time, crops ROI box, runs RapidOCR, and returns preview base64 image + detected text."""
    try:
        data = await asyncio.to_thread(
            preview_ocr_frame,
            req.video_filename or req.video_file_path,
            req.current_time,
            req.roi
        )
        return data
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@app.post("/api/video/ocr-hardsub")
async def ocr_hardsub_endpoint(req: VideoHardsubOcrRequest):
    """Starts asynchronous background hardsub OCR extraction for the video/selected range."""
    try:
        job_id = await start_hardsub_ocr_task(
            video_path_or_name=req.video_filename or req.video_file_path,
            roi=req.roi,
            start_time=req.start_time or 0.0,
            end_time=req.end_time,
            sample_fps=req.sample_fps or 2.0,
            confidence_threshold=req.confidence_threshold or 0.45,
            min_duration=req.min_duration or 0.6,
            auto_translate_to_khmer=req.auto_translate_to_khmer,
            translation_provider=req.translation_provider or "google_free",
            gemini_api_key=req.gemini_api_key,
            job_id=req.job_id
        )
        return {"status": "started", "job_id": job_id}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/video/ocr-progress/{job_id}")
async def ocr_progress_endpoint(job_id: str):
    """Returns real-time progress and results for the OCR extraction job."""
    return get_ocr_job_status(job_id)

@app.post("/api/video/ocr-cancel/{job_id}")
async def ocr_cancel_endpoint(job_id: str):
    """Cancels an ongoing OCR extraction job."""
    success = cancel_ocr_job(job_id)
    return {"status": "cancelled" if success else "not_found", "job_id": job_id}

# ==================== UVR Vocal & Speech Separation ====================

@app.post("/api/audio/separate-vocals")
async def separate_vocals_endpoint(req: VocalSeparationRequest):
    try:
        res = await separate_audio_vocals(req.video_filename)
        return res
    except Exception as e:
        print(f"UVR separation error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/offline/status")
async def get_offline_status():
    return {
        "status": "ready",
        "whisper_stt_offline": True,
        "mms_khmer_tts_offline": is_mms_khmer_available(),
        "nllb_translation_offline": is_nllb_available()
    }

# ==================== AI Translation ====================

@app.post("/api/translate")
async def translate_subtitles(req: TranslationRequest):
    try:
        dub_fit_enabled = getattr(req, "dub_fit", True)
        if req.provider == "gemini":
            translated = await translate_batch_gemini(
                req.items,
                source_lang=req.source_lang,
                target_lang=req.target_lang,
                api_key=resolve_gemini_api_key(req.gemini_api_key),
                dub_fit=dub_fit_enabled
            )
        elif req.provider in ["nllb", "nllb_offline", "offline"]:
            translated = await translate_batch_nllb_offline(
                req.items,
                source_lang=req.source_lang,
                target_lang=req.target_lang,
                dub_fit=dub_fit_enabled
            )
        else:
            translated = await translate_batch_google_free(
                req.items,
                source_lang=req.source_lang,
                target_lang=req.target_lang,
                dub_fit=dub_fit_enabled
            )
        return {"items": translated}
    except Exception as e:
        print(f"Translation API error: {e}")
        raise HTTPException(status_code=500, detail=f"Translation failed: {str(e)}")

@app.post("/api/translate/dub-fit")
async def dub_fit_subtitles_endpoint(req: DubFitRequest):
    """Refines and condenses Khmer translations to strictly fit character speech timing (Dub-Fit)."""
    try:
        polished = await polish_dub_fit_batch(
            req.items,
            target_lang=req.target_lang,
            api_key=resolve_gemini_api_key(req.gemini_api_key)
        )
        return {"items": polished}
    except Exception as e:
        print(f"Dub-Fit polish API error: {e}")
        raise HTTPException(status_code=500, detail=f"Dub-Fit polish failed: {str(e)}")

# ==================== Text-to-Speech (Edge-TTS & Meta MMS Offline) ====================

@app.get("/api/tts/voices")
async def list_voices():
    voices = await get_all_voices()
    return {"voices": voices}

@app.post("/api/tts/generate-item")
async def tts_single_item(req: TTSGenerateItemRequest):
    try:
        chosen_voice = req.voice
        if not chosen_voice:
            chosen_voice = "km-KH-PisethNeural" if req.gender == "Male" else "km-KH-SreymomNeural"
            
        res = await generate_speech_for_text(
            text=req.text,
            voice=chosen_voice,
            rate=req.rate,
            pitch=req.pitch,
            volume=req.volume,
            target_duration=req.target_duration,
            auto_fit=req.auto_fit,
            custom_speed=getattr(req, "speed", None),
            engine=getattr(req, "engine", "edge-tts") or "edge-tts",
            gender=req.gender or "Female"
        )
        return res
    except Exception as e:
        log_backend_error("Single TTS error", e)
        raise HTTPException(status_code=500, detail=f"TTS error: {str(e)}")

@app.post("/api/tts/generate-batch")
@app.post("/api/tts/batch")
async def tts_batch(req: TTSBatchRequest):
    try:
        updated_items = await generate_batch_tts(
            items=req.items,
            use_translation=req.use_translation,
            voice_male=req.voice_male,
            voice_female=req.voice_female,
            rate=req.rate,
            pitch=req.pitch,
            volume=req.volume,
            auto_fit=req.auto_fit,
            engine=getattr(req, "engine", "edge-tts") or "edge-tts"
        )
        return {"items": updated_items}
    except Exception as e:
        log_backend_error("Batch TTS error", e)
        raise HTTPException(status_code=500, detail=f"Batch TTS error: {str(e)}")

@app.post("/api/tts/auto-speed-fit")
async def auto_speed_fit_endpoint(req: AutoSpeedFitRequest):
    """Time-stretches audio clips that exceed their subtitle slots using pitch-preserved atempo."""
    try:
        updated = await auto_speed_fit_batch(
            req.items,
            max_tempo=req.max_tempo,
            min_slot_duration=req.min_slot_duration
        )
        return {"items": updated}
    except Exception as e:
        print(f"Auto speed fit API error: {e}")
        raise HTTPException(status_code=500, detail=f"Auto speed fit failed: {str(e)}")

# ==================== System & Local PC Fonts ====================

_CACHED_SYSTEM_FONTS = None

def get_system_installed_fonts():
    global _CACHED_SYSTEM_FONTS
    if _CACHED_SYSTEM_FONTS is not None:
        return _CACHED_SYSTEM_FONTS

    fonts = set()
    khmer_keywords = [
        "khmer", "kantumruy", "moul", "siemreap", "battambang", "leelawadee",
        "dangrek", "bokor", "chenla", "preah", "chrieng", "fasthand", "freehand",
        "koulen", "angkor", "bayon", "content", "muol", "akbalthom", "nida",
        "rotanak", "mondulkiri", "kampot", "kampong", "busra"
    ]

    # Windows registry fonts inspection
    if sys.platform == "win32":
        try:
            import winreg
            import re
            for root, key_path in [
                (winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\Microsoft\Windows NT\CurrentVersion\Fonts"),
                (winreg.HKEY_CURRENT_USER, r"SOFTWARE\Microsoft\Windows NT\CurrentVersion\Fonts")
            ]:
                try:
                    with winreg.OpenKey(root, key_path) as key:
                        val_count = winreg.QueryInfoKey(key)[1]
                        for i in range(val_count):
                            val_name, _, _ = winreg.EnumValue(key, i)
                            clean_name = re.sub(r"\s*\([^)]*\)$", "", val_name).strip()
                            if "&" in clean_name:
                                for part in clean_name.split("&"):
                                    p = part.strip()
                                    if p:
                                        fonts.add(p)
                            elif clean_name:
                                fonts.add(clean_name)
                except Exception:
                    pass
        except Exception as e:
            print(f"Notice: Font detection error: {e}")

    # Fallback default fonts if registry returned nothing or on non-Windows
    default_khmer = [
        "Kantumruy Pro", "Kantumruy", "Khmer OS Siemreap", "Khmer OS Battambang",
        "Khmer OS Muol", "Khmer OS Content", "Khmer OS Bokor", "Khmer OS Dangrek",
        "Khmer OS Fasthand", "Khmer OS Freehand", "Leelawadee UI", "Noto Sans Khmer"
    ]
    for df in default_khmer:
        fonts.add(df)

    all_sorted = sorted(list(fonts), key=lambda s: s.lower())

    khmer_fonts = [
        f for f in all_sorted
        if any(kw in f.lower() for kw in khmer_keywords)
    ]
    # Priority favorites at top of list
    priority_khmer = [
        "Kantumruy Pro", "Khmer OS Siemreap", "Khmer OS Battambang",
        "Khmer OS Muol", "Khmer OS Content", "Leelawadee UI", "Battambang", "Moul"
    ]
    khmer_sorted = []
    for pk in priority_khmer:
        matches = [f for f in khmer_fonts if f.lower() == pk.lower()]
        if matches and matches[0] not in khmer_sorted:
            khmer_sorted.append(matches[0])
    for f in khmer_fonts:
        if f not in khmer_sorted:
            khmer_sorted.append(f)

    popular_system = [
        "Arial", "Segoe UI", "Tahoma", "Calibri", "Impact",
        "Trebuchet MS", "Verdana", "Times New Roman"
    ]
    popular_found = [f for f in popular_system if f in fonts]

    _CACHED_SYSTEM_FONTS = {
        "khmer": khmer_sorted,
        "popular": popular_found or popular_system,
        "all": all_sorted,
        "total_count": len(all_sorted),
        "khmer_count": len(khmer_sorted)
    }
    return _CACHED_SYSTEM_FONTS

@app.get("/api/system/fonts")
async def get_system_fonts_endpoint():
    """Returns fonts installed locally on this PC, categorized for subtitle rendering."""
    return get_system_installed_fonts()

# ==================== Google Gemini Persistent Settings ====================

SETTINGS_FILE = STORAGE_DIR / "settings.json"

def get_app_settings() -> dict:
    if SETTINGS_FILE.exists():
        try:
            with open(SETTINGS_FILE, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            pass
    return {}

def save_app_settings(settings: dict):
    try:
        with open(SETTINGS_FILE, "w", encoding="utf-8") as f:
            json.dump(settings, f, indent=2, ensure_ascii=False)
    except Exception as e:
        print(f"Error saving settings: {e}")

def resolve_gemini_api_key(req_key: Optional[str] = None) -> Optional[str]:
    return resolve_key("gemini_api_key", req_key)

def resolve_key(name: str, req_val: Optional[str] = None) -> Optional[str]:
    if req_val and req_val.strip():
        return req_val.strip()
    settings = get_app_settings()
    saved = settings.get(name)
    if saved and saved.strip():
        return saved.strip()
    # Check if Google account is connected for Gemini
    if name == "gemini_api_key":
        g_acc = settings.get("google_account", {})
        if g_acc.get("connected") and g_acc.get("access_token"):
            return g_acc.get("access_token")
    env_name = name.upper()
    return os.getenv(env_name)

class SaveGeminiKeyRequest(BaseModel):
    api_key: str

@app.get("/api/settings/gemini-key")
async def get_gemini_key_status_endpoint():
    """Returns whether Google Gemini is connected and a masked version of the key."""
    key = resolve_gemini_api_key()
    if key:
        masked = key[:6] + "..." + key[-4:] if len(key) > 10 else "***"
        return {"is_connected": True, "masked_key": masked}
    return {"is_connected": False, "masked_key": None}

@app.post("/api/settings/gemini-key")
async def save_gemini_key_endpoint(req: SaveGeminiKeyRequest):
    """Validates the Gemini API key against Google's API, then saves to disk."""
    key = (req.api_key or "").strip()
    if not key:
        raise HTTPException(status_code=400, detail="API key cannot be empty")

    # Use Google's standard ListModels endpoint to validate the key across v1beta and v1.
    # This automatically discovers which models are active for the user's specific account.
    active_models = []
    verified = False
    last_err_detail = "Invalid Google Gemini API key"

    for api_ver in ["v1beta", "v1"]:
        try:
            url = f"https://generativelanguage.googleapis.com/{api_ver}/models?key={key}"
            async with httpx.AsyncClient(timeout=12.0) as client:
                res = await client.get(url)
                if res.status_code == 200:
                    verified = True
                    data = res.json()
                    models_list = data.get("models", [])
                    for m in models_list:
                        m_name = m.get("name", "").replace("models/", "")
                        supported = m.get("supportedGenerationMethods", [])
                        if "generateContent" in supported:
                            active_models.append(m_name)
                    break
                else:
                    try:
                        err_json = res.json()
                        last_err_detail = err_json.get("error", {}).get("message", last_err_detail)
                    except Exception:
                        last_err_detail = res.text
        except httpx.RequestError as e:
            last_err_detail = f"Network connection error: {str(e)}"

    if not verified:
        raise HTTPException(status_code=400, detail=f"Google API Error: {last_err_detail}")

    settings = get_app_settings()
    settings["gemini_api_key"] = key
    if active_models:
        settings["gemini_models"] = active_models
    save_app_settings(settings)
    masked = key[:6] + "..." + key[-4:] if len(key) > 10 else "***"
    return {
        "status": "connected",
        "is_connected": True,
        "masked_key": masked,
        "active_models": active_models[:5],
        "message": f"Google Gemini Verified! Found {len(active_models)} active models."
    }


# ==================== Studio Tools Persistent Settings ====================

@app.get("/api/settings/studio")
async def get_studio_settings_endpoint():
    """Returns persistent studio tool configurations (Delogo, Watermark, Mirror, Ducking, Style)."""
    settings = get_app_settings()
    return settings.get("studio_settings", {})

@app.post("/api/settings/studio")
async def save_studio_settings_endpoint(req: dict = Body(...)):
    """Persists studio tool configurations to settings.json so they survive app restarts and reboots."""
    if not isinstance(req, dict):
        raise HTTPException(status_code=400, detail="Invalid settings format")
    settings = get_app_settings()
    current_studio = settings.get("studio_settings", {})
    current_studio.update(req)
    settings["studio_settings"] = current_studio
    save_app_settings(settings)
    return {"status": "saved", "settings": current_studio}


# ==================== Google Account OAuth 2.0 Integration ====================

class GoogleOAuthConfigRequest(BaseModel):
    client_id: str
    client_secret: str

@app.get("/api/auth/google/status")
async def get_google_auth_status_endpoint():
    """Returns the current connection status of Google Account."""
    settings = get_app_settings()
    acc = settings.get("google_account", {})
    client_id = settings.get("google_client_id") or os.getenv("GOOGLE_CLIENT_ID")
    return {
        "connected": bool(acc.get("connected")),
        "has_client_config": bool(client_id),
        "email": acc.get("email"),
        "name": acc.get("name"),
        "picture": acc.get("picture"),
        "connected_at": acc.get("connected_at")
    }

@app.post("/api/auth/google/config")
async def save_google_oauth_config_endpoint(req: GoogleOAuthConfigRequest):
    """Saves Google OAuth Client ID & Secret to settings."""
    settings = get_app_settings()
    settings["google_client_id"] = (req.client_id or "").strip()
    settings["google_client_secret"] = (req.client_secret or "").strip()
    save_app_settings(settings)
    return {"status": "success", "has_client_config": True}

@app.get("/api/auth/google/login")
async def google_login_endpoint():
    """Generates the Google OAuth 2.0 authorization URL."""
    settings = get_app_settings()
    client_id = settings.get("google_client_id") or os.getenv("GOOGLE_CLIENT_ID")
    if not client_id:
        return {
            "status": "needs_config",
            "message": "Google Client ID is not configured yet. Please enter your Client ID first."
        }

    redirect_uri = "http://127.0.0.1:8800/api/auth/google/callback"
    scopes = "openid email profile"
    auth_url = (
        f"https://accounts.google.com/o/oauth2/v2/auth?"
        f"client_id={urllib.parse.quote(client_id)}&"
        f"redirect_uri={urllib.parse.quote(redirect_uri)}&"
        f"response_type=code&"
        f"scope={urllib.parse.quote(scopes)}&"
        f"access_type=offline&"
        f"prompt=consent"
    )
    return {"status": "ok", "auth_url": auth_url}

@app.post("/api/auth/google/open-browser")
async def google_open_browser_endpoint():
    """Opens Google OAuth in the user's default system web browser (Chrome/Edge)."""
    settings = get_app_settings()
    client_id = settings.get("google_client_id") or os.getenv("GOOGLE_CLIENT_ID")
    if not client_id:
        return {
            "status": "needs_config",
            "message": "Google Client ID is not configured yet. Please enter your Client ID first."
        }

    redirect_uri = "http://127.0.0.1:8800/api/auth/google/callback"
    scopes = "openid email profile"
    auth_url = (
        f"https://accounts.google.com/o/oauth2/v2/auth?"
        f"client_id={urllib.parse.quote(client_id)}&"
        f"redirect_uri={urllib.parse.quote(redirect_uri)}&"
        f"response_type=code&"
        f"scope={urllib.parse.quote(scopes)}&"
        f"access_type=offline&"
        f"prompt=consent"
    )
    import webbrowser
    try:
        webbrowser.open(auth_url)
        opened = True
    except Exception as e:
        print(f"Notice: webbrowser open: {e}")
        opened = False
    return {"status": "ok", "auth_url": auth_url, "opened": opened}

@app.get("/api/auth/google/callback")
async def google_auth_callback_endpoint(code: Optional[str] = None, error: Optional[str] = None):
    """Handles Google OAuth redirect, exchanges code for access tokens & profile info."""
    if error:
        return HTMLResponse(
            f"<html><body style='background:#0f172a;color:#ef4444;font-family:sans-serif;text-align:center;padding:50px;'>"
            f"<h2>Google Authorization Cancelled</h2><p>{error}</p>"
            f"<script>setTimeout(() => window.close(), 3000);</script></body></html>"
        )
    if not code:
        return HTMLResponse("<html><body><h3>Authorization code missing</h3></body></html>")

    settings = get_app_settings()
    client_id = settings.get("google_client_id") or os.getenv("GOOGLE_CLIENT_ID")
    client_secret = settings.get("google_client_secret") or os.getenv("GOOGLE_CLIENT_SECRET")
    redirect_uri = "http://127.0.0.1:8800/api/auth/google/callback"

    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            token_res = await client.post(
                "https://oauth2.googleapis.com/token",
                data={
                    "code": code,
                    "client_id": client_id,
                    "client_secret": client_secret,
                    "redirect_uri": redirect_uri,
                    "grant_type": "authorization_code"
                }
            )
            if token_res.status_code != 200:
                return HTMLResponse(
                    f"<html><body style='background:#0f172a;color:#ef4444;font-family:sans-serif;text-align:center;padding:50px;'>"
                    f"<h2>Failed to exchange Google token</h2><p>{token_res.text}</p></body></html>"
                )
            token_data = token_res.json()
            access_token = token_data.get("access_token")
            refresh_token = token_data.get("refresh_token")

            user_res = await client.get(
                "https://www.googleapis.com/oauth2/v2/userinfo",
                headers={"Authorization": f"Bearer {access_token}"}
            )
            user_data = user_res.json() if user_res.status_code == 200 else {}

        user_email = user_data.get("email", "Google User")
        settings["google_account"] = {
            "connected": True,
            "email": user_email,
            "name": user_data.get("name", "Google Account"),
            "picture": user_data.get("picture"),
            "access_token": access_token,
            "refresh_token": refresh_token,
            "connected_at": time.strftime("%Y-%m-%d %H:%M:%S")
        }
        save_app_settings(settings)

        return HTMLResponse(
            f"""<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Google Connected - MK Movie Studio</title>
</head>
<body style="background:#0b0f19;color:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;">
  <div style="background:#1e293b;border:1.5px solid #10b981;border-radius:16px;padding:36px;max-width:440px;text-align:center;box-shadow:0 20px 50px rgba(0,0,0,0.6);">
    <div style="width:54px;height:54px;border-radius:50%;background:rgba(16,185,129,0.15);border:2px solid #10b981;display:flex;align-items:center;justify-content:center;margin:0 auto 16px auto;font-size:26px;color:#10b981;">
      ✓
    </div>
    <h2 style="color:#34d399;margin:0 0 10px 0;">Google Account Connected!</h2>
    <p style="color:#e2e8f0;font-size:14px;margin:0 0 8px 0;">បានភ្ជាប់គណនី Google <b>{user_email}</b> ជាមួយ MK Movie Studio ដោយជោគជ័យ!</p>
    <p style="color:#94a3b8;font-size:12px;margin:0 0 20px 0;">អ្នកអាចត្រឡប់ទៅកាន់កម្មវិធី MK Movie Studio វិញបានហើយ។</p>
    <button onclick="window.close()" style="background:#2563eb;color:#fff;border:none;padding:10px 24px;border-radius:8px;font-weight:700;cursor:pointer;">
      បិទផ្ទាំងនេះ (Close Window)
    </button>
  </div>
  <script>
    if (window.opener) {{
      try {{ window.opener.postMessage({{ type: 'GOOGLE_AUTH_SUCCESS', email: '{user_email}' }}, '*'); }} catch(e){{}}
    }}
    setTimeout(() => {{ try {{ window.close(); }} catch(e){{}} }}, 2500);
  </script>
</body>
</html>"""
        )
    except Exception as e:
        return HTMLResponse(f"<html><body style='background:#0f172a;color:#ef4444;padding:40px;'><h3>OAuth Error: {str(e)}</h3></body></html>")

@app.post("/api/auth/google/disconnect")
async def google_disconnect_endpoint():
    """Disconnects Google Account and removes stored tokens."""
    settings = get_app_settings()
    settings.pop("google_account", None)
    save_app_settings(settings)
    return {"status": "disconnected", "connected": False}

@app.delete("/api/settings/gemini-key")
async def delete_gemini_key_endpoint():
    """Disconnects and removes the stored Google Gemini key."""
    settings = get_app_settings()
    settings.pop("gemini_api_key", None)
    save_app_settings(settings)
    return {"status": "disconnected", "is_connected": False}

# ==================== AI Cover & Thumbnail Generator ====================

class ThumbnailAiGenerateRequest(BaseModel):
    prompt: str
    aspect_ratio: str = "16:9"
    style: str = "cinematic"
    provider: str = "free_flux"
    gemini_api_key: Optional[str] = None
    openai_api_key: Optional[str] = None
    xai_api_key: Optional[str] = None
    anthropic_api_key: Optional[str] = None
    deepseek_api_key: Optional[str] = None
    reference_image_b64: Optional[str] = None

class ThumbnailAiEnhancePromptRequest(BaseModel):
    prompt: str
    style: str = "cinematic"
    provider: str = "free_flux"
    gemini_api_key: Optional[str] = None

@app.post("/api/thumbnail/ai-enhance-prompt")
async def ai_enhance_prompt_endpoint(req: ThumbnailAiEnhancePromptRequest):
    """Enriches and translates image prompts into cinematic visual descriptions."""
    try:
        enhanced = await enhance_prompt_for_image(
            prompt=req.prompt,
            style=req.style,
            provider=req.provider,
            gemini_api_key=resolve_key("gemini_api_key", req.gemini_api_key)
        )
        return {"prompt": enhanced}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


class ThumbnailAiMatchPosterRequest(BaseModel):
    reference_image_b64: str
    gemini_api_key: Optional[str] = None
    openai_api_key: Optional[str] = None

@app.post("/api/thumbnail/ai-match-poster")
async def ai_match_poster_endpoint(req: ThumbnailAiMatchPosterRequest):
    """Scans and reverse-engineers a movie poster image into an accurate visual prompt."""
    try:
        result = await analyze_poster_vision(
            reference_image_b64=req.reference_image_b64,
            gemini_api_key=resolve_key("gemini_api_key", req.gemini_api_key),
            openai_api_key=resolve_key("openai_api_key", req.openai_api_key)
        )
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/thumbnail/ai-generate")
async def ai_generate_thumbnail_endpoint(req: ThumbnailAiGenerateRequest):
    """Generates an AI background cover using Gemini, ChatGPT, Grok, Claude, DeepSeek, or Free AI (FLUX, SDXL, SANA, Anime)."""
    try:
        result = await generate_ai_cover_image(
            prompt=req.prompt,
            aspect_ratio=req.aspect_ratio,
            style=req.style,
            provider=req.provider,
            gemini_api_key=resolve_key("gemini_api_key", req.gemini_api_key),
            openai_api_key=resolve_key("openai_api_key", req.openai_api_key),
            xai_api_key=resolve_key("xai_api_key", req.xai_api_key),
            anthropic_api_key=resolve_key("anthropic_api_key", req.anthropic_api_key),
            deepseek_api_key=resolve_key("deepseek_api_key", req.deepseek_api_key),
            reference_image_b64=req.reference_image_b64
        )
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

class ThumbnailAiSuggestTitlesRequest(BaseModel):
    prompt: str
    gemini_api_key: Optional[str] = None

@app.post("/api/thumbnail/ai-suggest-titles")
async def ai_suggest_titles_endpoint(req: ThumbnailAiSuggestTitlesRequest):
    """Generates catchy Khmer titles & subtitle hooks for cover typography."""
    try:
        result = await suggest_khmer_titles(
            prompt=req.prompt,
            gemini_api_key=resolve_gemini_api_key(req.gemini_api_key)
        )
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

class PosterTranslateRequest(BaseModel):
    image_b64: str
    gemini_api_key: Optional[str] = None
    custom_title: Optional[str] = None

class TranslateTitleRequest(BaseModel):
    text: str
    source_lang: str = "auto"
    target_lang: str = "km"

@app.post("/api/thumbnail/translate-text")
async def translate_title_endpoint(req: TranslateTitleRequest):
    """Translates a foreign movie title to natural Khmer typography titles using free Google translation."""
    try:
        if not req.text.strip():
            raise HTTPException(status_code=400, detail="Text is empty")
        from .services.translator import translate_text_google_free
        clean_trans = await translate_text_google_free(req.text, source_lang=req.source_lang, target_lang=req.target_lang)
        clean = clean_trans.strip()
        
        v1 = clean
        v2 = clean.replace("!", "").strip() + "!" if not clean.endswith("!") else clean.replace("!", "").strip()
        v3 = f"រឿង៖ {clean.replace('!', '').strip()}"
        
        titles = []
        for t in [v1, v2, v3]:
            if t and t not in titles:
                titles.append(t)
                
        return {
            "status": "success",
            "original_title": req.text,
            "detected_language": "Chinese / Foreign",
            "khmer_titles": titles[:3],
            "khmer_subtitles": [
                "សម្រាយសាច់រឿងពេញ 1080p និយាយខ្មែរ",
                "ភាគ ០១ [ចប់] ល្អមើលជក់ចិត្ត ហាមរំលង!"
            ]
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/thumbnail/ai-translate-poster")
async def ai_translate_poster_endpoint(req: PosterTranslateRequest):
    """Detects foreign/Chinese title text from an uploaded poster image and translates it to natural Khmer movie titles."""
    try:
        result = await extract_and_translate_poster_title(
            image_b64=req.image_b64,
            gemini_api_key=resolve_gemini_api_key(req.gemini_api_key),
            custom_title=req.custom_title
        )
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# ==================== Video Rendering & Burning ====================

@app.get("/api/render/progress/{job_id}")
async def get_render_progress_endpoint(job_id: str):
    """Returns real-time render percentage progress for the specified job_id"""
    return get_render_progress(job_id)

@app.post("/api/render/burn")
async def burn_video_endpoint(req: VideoBurnRequest, background_tasks: BackgroundTasks):
    try:
        try:
            with open(STORAGE_DIR / "last_burn_req.json", "w", encoding="utf-8") as f_req:
                f_req.write(req.model_dump_json(indent=2))
        except Exception:
            pass
        # Extra safety check: if dubbing is requested, make sure all items have valid audio on disk!
        if req.include_dubbing and req.items:
            def audio_file_exists(it):
                if not it.audio_url:
                    return False
                fname = Path(str(it.audio_url).split("?")[0]).name
                return (AUDIO_CACHE_DIR / fname).exists() or (UPLOADS_DIR / fname).exists()

            missing_audio_items = [it for it in req.items if not audio_file_exists(it)]
            if missing_audio_items:
                print(f"Notice: include_dubbing=True but {len(missing_audio_items)}/{len(req.items)} items lack audio on disk. Auto-generating Edge-TTS...")
                generated = await generate_batch_tts(
                    items=missing_audio_items,
                    use_translation=req.use_translation,
                    auto_fit=True
                )
                gen_lookup = {it.id: it for it in generated}
                req.items = [gen_lookup.get(it.id, it) for it in req.items]

        # Dynamically reload services to ensure latest resolver, filter pipelines and GPU flags are active
        from .services import whisper_stt, ffmpeg_runner
        import importlib
        importlib.reload(whisper_stt)
        importlib.reload(ffmpeg_runner)
        export_filename = await asyncio.to_thread(ffmpeg_runner.render_and_burn_video, req)
        return {
            "status": "success",
            "export_filename": export_filename,
            "download_url": f"/api/exports/{urllib.parse.quote(export_filename)}"
        }
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Burn render failed: {str(e)}")

@app.post("/api/render/concat")
async def concat_videos_endpoint(req: VideoConcatRequest):
    try:
        if not req.video_filenames:
            raise HTTPException(status_code=400, detail="No video filenames provided for concatenation.")
        export_filename = await asyncio.to_thread(
            concat_videos,
            req.video_filenames,
            req.custom_output_filename,
            req.job_id
        )
        return {
            "status": "success",
            "export_filename": export_filename,
            "download_url": f"/api/exports/{urllib.parse.quote(export_filename)}"
        }
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Video concatenation failed: {str(e)}")

@app.post("/api/render/split")
async def split_video_endpoint(req: VideoSplitRequest):
    try:
        if not req.video_filename:
            raise HTTPException(status_code=400, detail="No video filename provided.")
        if not req.segments:
            raise HTTPException(status_code=400, detail="No segments provided for splitting.")
        results = await asyncio.to_thread(
            split_video,
            req.video_filename,
            req.segments,
            req.job_id
        )
        return {
            "status": "success",
            "results": results
        }
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Video splitting failed: {str(e)}")

@app.post("/api/render/speed")
async def speed_video_endpoint(req: VideoSpeedRequest):
    try:
        if not req.video_filename:
            raise HTTPException(status_code=400, detail="No video filename provided.")
        result = await asyncio.to_thread(
            render_speed_video,
            video_filename=req.video_filename,
            speed=req.speed,
            keep_pitch=req.keep_pitch,
            use_gpu=req.use_amf_gpu,
            custom_output_filename=req.custom_output_filename,
            job_id=req.job_id
        )
        return result
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Video speed render failed: {str(e)}")

@app.post("/api/render/mirror")
async def mirror_video_endpoint(req: VideoMirrorRequest):
    try:
        if not req.video_filename:
            raise HTTPException(status_code=400, detail="No video filename provided.")
        result = await asyncio.to_thread(
            render_mirror_video,
            video_filename=req.video_filename,
            mirror_horizontal=req.mirror_horizontal,
            flip_vertical=req.flip_vertical,
            rotate_angle=req.rotate_angle,
            use_gpu=req.use_amf_gpu,
            custom_output_filename=req.custom_output_filename,
            job_id=req.job_id
        )
        return result
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Video mirror failed: {str(e)}")

@app.get("/api/video/probe")
async def probe_video_endpoint(filename: str):
    try:
        fpath = resolve_video_file(filename)
        metadata = await asyncio.to_thread(probe_video, fpath)
        return {
            "status": "success",
            "filename": fpath.name,
            "metadata": metadata
        }
    except Exception as e:
        raise HTTPException(status_code=404, detail=f"Video probe failed: {str(e)}")

# ==================== System App Update & Rebuild ====================

_APP_UPDATE_LOCK = threading.Lock()
_APP_UPDATE_STATE = {
    "status": "idle",  # idle | building | success | error | detached
    "progress": 0,
    "step": "",
    "message": "",
    "logs": [],
    "started_at": None,
    "finished_at": None
}


def _resolve_project_root() -> Optional[Path]:
    """Finds the source root containing build_desktop_exe.bat & desktop_app.py without duplicating build logic."""
    candidates = []
    env_root = os.environ.get("MK_PROJECT_ROOT")
    if env_root:
        candidates.append(Path(env_root))
    try:
        candidates.append(Path(__file__).resolve().parent.parent.parent)
    except Exception:
        pass
    candidates.extend([
        BASE_DIR,
        BASE_DIR.parent,
        BASE_DIR.parent.parent,
        Path.cwd(),
        Path.cwd().parent,
        Path.cwd().parent.parent,
    ])
    seen = set()
    for cand in candidates:
        try:
            resolved = cand.resolve()
        except Exception:
            continue
        if resolved in seen:
            continue
        seen.add(resolved)
        if (resolved / "build_desktop_exe.bat").exists() and (resolved / "desktop_app.py").exists():
            return resolved
    return None


def _clean_pyinstaller_env() -> dict:
    """Strips PyInstaller bootloader env vars so build_desktop_exe.bat uses the project's Python cleanly."""
    env = os.environ.copy()
    for key in ("_MEIPASS2", "PYTHONHOME", "PYTHONPATH", "PYTHONEXECUTABLE"):
        env.pop(key, None)
    meipass = getattr(sys, "_MEIPASS", None)
    if meipass and "PATH" in env:
        meipass_norm = os.path.normcase(os.path.abspath(meipass))
        parts = [
            p for p in env["PATH"].split(os.pathsep)
            if p and os.path.normcase(os.path.abspath(p)) != meipass_norm
        ]
        env["PATH"] = os.pathsep.join(parts)
    env["PYTHONUNBUFFERED"] = "1"
    env["NO_COLOR"] = "1"
    env["FORCE_COLOR"] = "0"
    return env


_ANSI_ESCAPE_RE = re.compile(r"\x1b\[[0-9;?]*[A-Za-z]")


class AppUpdateRequest(BaseModel):
    auto_relaunch: bool = True


def _run_app_update_worker(project_root: Path, bat_path: Path):
    """Runs build_desktop_exe.bat --nopause in background and captures live logs."""
    try:
        proc = subprocess.Popen(
            ["cmd.exe", "/c", "call", str(bat_path), "--nopause"],
            cwd=str(project_root),
            env=_clean_pyinstaller_env(),
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            encoding="utf-8",
            errors="replace",
            creationflags=SUBPROCESS_FLAGS
        )

        if proc.stdout:
            for raw_line in proc.stdout:
                line = _ANSI_ESCAPE_RE.sub("", raw_line).rstrip()
                if not line:
                    continue
                with _APP_UPDATE_LOCK:
                    logs = _APP_UPDATE_STATE["logs"]
                    logs.append(line)
                    if len(logs) > 120:
                        _APP_UPDATE_STATE["logs"] = logs[-120:]
                    if "[1/3]" in line:
                        _APP_UPDATE_STATE["progress"] = 20
                        _APP_UPDATE_STATE["step"] = "Building frontend assets (npm run build)..."
                    elif "[2/3]" in line:
                        _APP_UPDATE_STATE["progress"] = 55
                        _APP_UPDATE_STATE["step"] = "Packaging desktop executable (PyInstaller)..."
                    elif "[3/3]" in line:
                        _APP_UPDATE_STATE["progress"] = 88
                        _APP_UPDATE_STATE["step"] = "Bundling FFmpeg & AI models..."
                    elif "BUILD SUCCESSFUL" in line:
                        _APP_UPDATE_STATE["progress"] = 100
                        _APP_UPDATE_STATE["step"] = "Finalizing build..."

        returncode = proc.wait()
        with _APP_UPDATE_LOCK:
            _APP_UPDATE_STATE["finished_at"] = datetime.now().isoformat(timespec="seconds")
            if returncode == 0:
                _APP_UPDATE_STATE["status"] = "success"
                _APP_UPDATE_STATE["progress"] = 100
                _APP_UPDATE_STATE["step"] = "Completed"
                _APP_UPDATE_STATE["message"] = "Desktop app & frontend rebuilt successfully!"
            else:
                _APP_UPDATE_STATE["status"] = "error"
                _APP_UPDATE_STATE["step"] = "Failed"
                last_lines = _APP_UPDATE_STATE["logs"][-3:]
                err_hint = next((l for l in reversed(last_lines) if "error" in l.lower() or "no module" in l.lower()), last_lines[-1] if last_lines else "")
                _APP_UPDATE_STATE["message"] = f"Build exited with code {returncode}.{(' ' + err_hint) if err_hint else ''}"
    except Exception as exc:
        with _APP_UPDATE_LOCK:
            _APP_UPDATE_STATE["finished_at"] = datetime.now().isoformat(timespec="seconds")
            _APP_UPDATE_STATE["status"] = "error"
            _APP_UPDATE_STATE["step"] = "Failed"
            _APP_UPDATE_STATE["message"] = f"Update failed: {str(exc)}"


@app.get("/api/system/update-app/status")
async def get_app_update_status_endpoint():
    project_root = _resolve_project_root()
    exe_path = (project_root / "dist" / "MK-Subtitle-Studio" / "MK-Subtitle-Studio.exe") if project_root else None
    exe_exists = bool(exe_path and exe_path.exists())
    exe_updated_at = None
    if exe_exists:
        try:
            exe_updated_at = datetime.fromtimestamp(exe_path.stat().st_mtime).strftime("%Y-%m-%d %H:%M:%S")
        except Exception:
            pass
    with _APP_UPDATE_LOCK:
        state_copy = {
            **_APP_UPDATE_STATE,
            "logs": list(_APP_UPDATE_STATE["logs"])
        }
    return {
        **state_copy,
        "can_update": project_root is not None,
        "is_frozen": bool(getattr(sys, "frozen", False)),
        "project_root": str(project_root) if project_root else None,
        "exe_exists": exe_exists,
        "exe_path": str(exe_path) if exe_path else None,
        "exe_updated_at": exe_updated_at
    }


@app.post("/api/system/update-app")
async def trigger_app_update_endpoint(req: AppUpdateRequest = Body(default=AppUpdateRequest())):
    """Triggers build_desktop_exe.bat to rebuild frontend & standalone executable."""
    if sys.platform != "win32":
        raise HTTPException(status_code=400, detail="build_desktop_exe.bat is supported on Windows only.")

    project_root = _resolve_project_root()
    if not project_root:
        raise HTTPException(
            status_code=404,
            detail="Project source folder with build_desktop_exe.bat was not found."
        )

    bat_path = project_root / "build_desktop_exe.bat"
    exe_path = project_root / "dist" / "MK-Subtitle-Studio" / "MK-Subtitle-Studio.exe"

    with _APP_UPDATE_LOCK:
        if _APP_UPDATE_STATE["status"] == "building":
            return {
                "status": "already_running",
                "mode": "in_process",
                "message": "An app update build is already in progress."
            }

        if getattr(sys, "frozen", False):
            # Running inside MK-Subtitle-Studio.exe: desktop_app.py --build must terminate the .exe to overwrite files.
            # Launch an independent detached build console that runs build_desktop_exe.bat --nopause and relaunches.
            success_step = (
                f'if exist "{exe_path}" start "" "{exe_path}"'
                if req.auto_relaunch
                else 'echo Update complete! & timeout /t 3 >nul'
            )
            full_cmd = (
                f'title MK Subtitle Studio - Updating App '
                f'& cd /d "{project_root}" '
                f'& call "{bat_path}" --nopause '
                f'&& ({success_step}) '
                f'|| (echo. & echo [ERROR] App update failed. Press any key to close. & pause)'
            )
            create_new_console = getattr(subprocess, "CREATE_NEW_CONSOLE", 0x00000010)
            create_new_group = getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0x00000200)
            breakaway_flag = 0x01000000
            clean_env = _clean_pyinstaller_env()

            try:
                subprocess.Popen(
                    ["cmd.exe", "/c", full_cmd],
                    cwd=str(project_root),
                    env=clean_env,
                    creationflags=create_new_console | create_new_group | breakaway_flag,
                    close_fds=True
                )
            except OSError:
                subprocess.Popen(
                    ["cmd.exe", "/c", full_cmd],
                    cwd=str(project_root),
                    env=clean_env,
                    creationflags=create_new_console | create_new_group,
                    close_fds=True
                )

            _APP_UPDATE_STATE.update({
                "status": "detached",
                "progress": 15,
                "step": "Updating in external build window...",
                "message": "Rebuild started! This window will close momentarily and relaunch automatically.",
                "logs": [],
                "started_at": datetime.now().isoformat(timespec="seconds"),
                "finished_at": None
            })
            return {
                "status": "started",
                "mode": "detached_rebuild",
                "auto_relaunch": req.auto_relaunch,
                "message": _APP_UPDATE_STATE["message"]
            }

        # Running from source (dev mode): run build_desktop_exe.bat in background and stream logs to UI
        _APP_UPDATE_STATE.update({
            "status": "building",
            "progress": 5,
            "step": "Starting build_desktop_exe.bat...",
            "message": "Rebuilding frontend & desktop executable...",
            "logs": [],
            "started_at": datetime.now().isoformat(timespec="seconds"),
            "finished_at": None
        })

    worker = threading.Thread(target=_run_app_update_worker, args=(project_root, bat_path), daemon=True)
    worker.start()

    return {
        "status": "started",
        "mode": "in_process",
        "auto_relaunch": req.auto_relaunch,
        "message": "Rebuild started in background."
    }

# Mount frontend build static directory if present
if getattr(sys, 'frozen', False):
    frontend_dist = Path(sys._MEIPASS) / "frontend" / "dist"
else:
    frontend_dist = Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"

if frontend_dist.exists():
    app.mount("/", StaticFiles(directory=str(frontend_dist), html=True), name="frontend")

