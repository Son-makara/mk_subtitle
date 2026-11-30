import cv2
import numpy as np
import base64
import difflib
import asyncio
import uuid
import time
import importlib
from pathlib import Path
from typing import List, Dict, Any, Optional

from ..models.subtitle import SubtitleItem, OcrRoiBox
from .whisper_stt import resolve_media_file

_ocr_engine = None
_ocr_jobs: Dict[str, Dict[str, Any]] = {}


def get_ocr_engine():
    """Lazily initializes and returns the RapidOCR ONNX engine."""
    global _ocr_engine
    if _ocr_engine is None:
        try:
            rapidocr_pkg = importlib.import_module("rapidocr_onnxruntime")
            RapidOCRClass = getattr(rapidocr_pkg, "RapidOCR")
            _ocr_engine = RapidOCRClass()
        except Exception as e:
            raise ImportError(
                "Module 'rapidocr_onnxruntime' is not installed in the active Python environment. "
                "Please install it with: pip install rapidocr-onnxruntime"
            ) from e
    return _ocr_engine


def _crop_roi(frame: np.ndarray, roi: OcrRoiBox):
    h, w = frame.shape[:2]
    x1 = int(w * (max(0.0, min(roi.x, 100.0)) / 100.0))
    y1 = int(h * (max(0.0, min(roi.y, 100.0)) / 100.0))
    x2 = int(w * (max(0.0, min(roi.x + roi.width, 100.0)) / 100.0))
    y2 = int(h * (max(0.0, min(roi.y + roi.height, 100.0)) / 100.0))

    x1 = max(0, min(x1, w - 1))
    x2 = max(x1 + 4, min(x2, w))
    y1 = max(0, min(y1, h - 1))
    y2 = max(y1 + 4, min(y2, h))

    cropped = frame[y1:y2, x1:x2]
    return cropped, (x1, y1, x2, y2, w, h)


def preview_ocr_frame(
    video_path_or_name: str,
    current_time: float,
    roi: OcrRoiBox
) -> Dict[str, Any]:
    """
    Extracts a single frame from the video at current_time, crops the subtitle ROI,
    runs OCR, and returns the detected text along with a base64 preview of the cropped frame.
    """
    resolved_path = resolve_media_file(video_path_or_name, require_video=True)
    if not resolved_path or not resolved_path.exists():
        raise FileNotFoundError(f"Video file not found: {video_path_or_name}")

    cap = cv2.VideoCapture(str(resolved_path))
    if not cap.isOpened():
        raise RuntimeError(f"Could not open video file: {resolved_path}")

    try:
        fps = cap.get(cv2.CAP_PROP_FPS) or 25.0
        frame_idx = max(0, int(current_time * fps))
        cap.set(cv2.CAP_PROP_POS_FRAMES, frame_idx)

        ret, frame = cap.read()
        if not ret or frame is None:
            # Fallback to seek by msec
            cap.set(cv2.CAP_PROP_POS_MSEC, max(0.0, current_time * 1000.0))
            ret, frame = cap.read()

        if not ret or frame is None:
            raise RuntimeError(f"Could not read video frame at {current_time:.2f}s")

        cropped, (x1, y1, x2, y2, w, h) = _crop_roi(frame, roi)

        # Encode cropped frame to JPEG Base64 for instant preview
        ret_enc, buffer = cv2.imencode(".jpg", cropped, [int(cv2.IMWRITE_JPEG_QUALITY), 85])
        preview_b64 = ""
        if ret_enc:
            preview_b64 = f"data:image/jpeg;base64,{base64.b64encode(buffer).decode('utf-8')}"

        # Run OCR
        engine = get_ocr_engine()
        ocr_result, _ = engine(cropped)

        detected_lines = []
        full_text_list = []
        confidences = []

        if ocr_result:
            for item in ocr_result:
                # Format: [box_coordinates, text, confidence]
                if len(item) >= 3:
                    box, txt, conf = item[0], str(item[1]).strip(), float(item[2])
                    if txt:
                        detected_lines.append({
                            "text": txt,
                            "confidence": round(conf, 3),
                            "box": box
                        })
                        full_text_list.append(txt)
                        confidences.append(conf)

        avg_conf = round(sum(confidences) / len(confidences), 3) if confidences else 0.0
        combined_text = " ".join(full_text_list)

        return {
            "success": True,
            "text": combined_text,
            "lines": detected_lines,
            "confidence": avg_conf,
            "preview_image": preview_b64,
            "timestamp": round(current_time, 2),
            "video_width": w,
            "video_height": h,
            "roi_pixels": {"x1": x1, "y1": y1, "x2": x2, "y2": y2}
        }
    finally:
        cap.release()


def text_similarity(a: str, b: str) -> float:
    """Calculates string similarity using difflib SequenceMatcher."""
    if not a and not b:
        return 1.0
    if not a or not b:
        return 0.0
    a_clean = a.strip().lower()
    b_clean = b.strip().lower()
    if a_clean == b_clean:
        return 1.0
    return difflib.SequenceMatcher(None, a_clean, b_clean).ratio()


def get_ocr_job_status(job_id: str) -> Dict[str, Any]:
    """Returns current state and progress for an OCR extraction job."""
    return _ocr_jobs.get(job_id, {"status": "not_found", "progress": 0})


def cancel_ocr_job(job_id: str) -> bool:
    """Cancels an ongoing OCR extraction job."""
    if job_id in _ocr_jobs:
        _ocr_jobs[job_id]["cancelled"] = True
        _ocr_jobs[job_id]["status"] = "cancelled"
        return True
    return False


def _run_hardsub_ocr_worker(
    job_id: str,
    video_path: Path,
    roi: OcrRoiBox,
    start_time: float,
    end_time: Optional[float],
    sample_fps: float,
    confidence_threshold: float,
    min_duration: float,
    auto_translate_to_khmer: bool,
    translation_provider: str,
    gemini_api_key: Optional[str]
):
    """Synchronous worker that iterates video frames, extracts subtitle text, and clusters them."""
    cap = cv2.VideoCapture(str(video_path))
    if not cap.isOpened():
        _ocr_jobs[job_id]["status"] = "failed"
        _ocr_jobs[job_id]["error"] = f"Failed to open video file: {video_path}"
        return

    try:
        video_fps = cap.get(cv2.CAP_PROP_FPS) or 25.0
        total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
        video_duration = (total_frames / video_fps) if video_fps > 0 else 0.0

        scan_start = max(0.0, float(start_time or 0.0))
        scan_end = min(video_duration, float(end_time)) if (end_time and end_time > 0) else video_duration
        if scan_end <= scan_start:
            scan_end = video_duration

        total_scan_duration = max(0.1, scan_end - scan_start)
        step_sec = max(0.2, 1.0 / max(0.5, float(sample_fps or 2.0)))

        _ocr_jobs[job_id]["total_seconds"] = round(total_scan_duration, 2)
        _ocr_jobs[job_id]["status"] = "scanning"

        engine = get_ocr_engine()

        raw_segments: List[Dict[str, Any]] = []
        current_sub: Optional[Dict[str, Any]] = None
        prev_thumb = None

        t = scan_start
        last_progress_update = time.time()

        while t <= scan_end:
            if _ocr_jobs[job_id].get("cancelled"):
                _ocr_jobs[job_id]["status"] = "cancelled"
                return

            frame_idx = max(0, int(t * video_fps))
            cap.set(cv2.CAP_PROP_POS_FRAMES, frame_idx)
            ret, frame = cap.read()

            if not ret or frame is None:
                # Seek fallback
                cap.set(cv2.CAP_PROP_POS_MSEC, max(0.0, t * 1000.0))
                ret, frame = cap.read()

            if not ret or frame is None:
                t += step_sec
                continue

            cropped, _ = _crop_roi(frame, roi)

            # Fast frame diff optimization (downscale thumbnail)
            thumb = cv2.resize(cv2.cvtColor(cropped, cv2.COLOR_BGR2GRAY), (64, 16))
            is_same_as_prev = False
            if prev_thumb is not None:
                diff = np.mean(np.abs(thumb.astype(np.float32) - prev_thumb.astype(np.float32)))
                if diff < 3.5:
                    is_same_as_prev = True
            prev_thumb = thumb

            detected_text = ""
            conf = 0.0

            if is_same_as_prev and current_sub is not None:
                # Same image as previous frame: extend active subtitle duration without expensive OCR
                current_sub["end_time"] = round(t + step_sec, 2)
            else:
                # Frame changed: run RapidOCR
                ocr_result, _ = engine(cropped)
                if ocr_result:
                    text_parts = []
                    conf_parts = []
                    for item in ocr_result:
                        if len(item) >= 3:
                            txt = str(item[1]).strip()
                            c = float(item[2])
                            if txt and c >= confidence_threshold:
                                text_parts.append(txt)
                                conf_parts.append(c)
                    if text_parts:
                        detected_text = " ".join(text_parts)
                        conf = sum(conf_parts) / len(conf_parts)

                # Deduplicate and cluster with previous subtitle
                if detected_text:
                    if current_sub is not None:
                        sim = text_similarity(current_sub["text"], detected_text)
                        if sim >= 0.70:
                            # Continuation of the same text
                            current_sub["end_time"] = round(t + step_sec, 2)
                            # Keep the longer / clearer detection
                            if len(detected_text) > len(current_sub["text"]):
                                current_sub["text"] = detected_text
                        else:
                            # Text changed: commit previous subtitle segment
                            if (current_sub["end_time"] - current_sub["start_time"]) >= min_duration:
                                raw_segments.append(current_sub)
                            # Start new subtitle segment
                            current_sub = {
                                "start_time": round(t, 2),
                                "end_time": round(t + step_sec, 2),
                                "text": detected_text,
                                "confidence": round(conf, 3)
                            }
                    else:
                        current_sub = {
                            "start_time": round(t, 2),
                            "end_time": round(t + step_sec, 2),
                            "text": detected_text,
                            "confidence": round(conf, 3)
                        }
                else:
                    # No text detected in this frame
                    if current_sub is not None:
                        if (current_sub["end_time"] - current_sub["start_time"]) >= min_duration:
                            raw_segments.append(current_sub)
                        current_sub = None

            # Periodic progress update
            if time.time() - last_progress_update >= 0.25:
                progress_pct = min(98.0, round(((t - scan_start) / total_scan_duration) * 100.0, 1))
                _ocr_jobs[job_id]["progress"] = progress_pct
                _ocr_jobs[job_id]["processed_seconds"] = round(t - scan_start, 2)
                _ocr_jobs[job_id]["subtitles_found"] = len(raw_segments) + (1 if current_sub else 0)
                last_progress_update = time.time()

            t += step_sec

        # Flush any remaining subtitle segment
        if current_sub is not None and (current_sub["end_time"] - current_sub["start_time"]) >= min_duration:
            raw_segments.append(current_sub)

        # Convert to SubtitleItem objects
        final_items: List[SubtitleItem] = []
        for idx, seg in enumerate(raw_segments, start=1):
            item = SubtitleItem(
                id=f"ocr_{uuid.uuid4().hex[:8]}",
                index=idx,
                start_time=seg["start_time"],
                end_time=seg["end_time"],
                text=seg["text"],
                translated_text="",
                gender="Male",
                audio_status="idle",
                speed=1.0,
                speaker="Narrator"
            )
            final_items.append(item)

        _ocr_jobs[job_id]["subtitles"] = [it.model_dump() for it in final_items]
        _ocr_jobs[job_id]["subtitles_found"] = len(final_items)

        # Auto-translation to Khmer if enabled
        if auto_translate_to_khmer and final_items:
            _ocr_jobs[job_id]["status"] = "translating"
            _ocr_jobs[job_id]["progress"] = 99.0
            try:
                loop = asyncio.new_event_loop()
                asyncio.set_event_loop(loop)
                from .translator import translate_batch_google_free, translate_batch_gemini

                if translation_provider == "gemini" and gemini_api_key:
                    translated_items = loop.run_until_complete(
                        translate_batch_gemini(
                            items=final_items,
                            api_key=gemini_api_key,
                            source_lang="auto",
                            target_lang="km",
                            dub_fit=True
                        )
                    )
                else:
                    translated_items = loop.run_until_complete(
                        translate_batch_google_free(
                            items=final_items,
                            source_lang="auto",
                            target_lang="km",
                            dub_fit=True
                        )
                    )
                final_items = translated_items
                _ocr_jobs[job_id]["subtitles"] = [it.model_dump() for it in final_items]
            except Exception as tr_err:
                print(f"[OCR Auto-Translate Notice]: {tr_err}")

        _ocr_jobs[job_id]["status"] = "completed"
        _ocr_jobs[job_id]["progress"] = 100.0

    except Exception as e:
        _ocr_jobs[job_id]["status"] = "failed"
        _ocr_jobs[job_id]["error"] = str(e)
    finally:
        cap.release()


async def start_hardsub_ocr_task(
    video_path_or_name: str,
    roi: OcrRoiBox,
    start_time: float = 0.0,
    end_time: Optional[float] = None,
    sample_fps: float = 2.0,
    confidence_threshold: float = 0.45,
    min_duration: float = 0.6,
    auto_translate_to_khmer: bool = True,
    translation_provider: str = "google_free",
    gemini_api_key: Optional[str] = None,
    job_id: Optional[str] = None
) -> str:
    """Spawns an asynchronous hardsub OCR extraction task and returns job_id."""
    resolved_path = resolve_media_file(video_path_or_name, require_video=True)
    if not resolved_path or not resolved_path.exists():
        raise FileNotFoundError(f"Video file not found: {video_path_or_name}")

    actual_job_id = job_id or f"ocr_{uuid.uuid4().hex[:8]}"
    _ocr_jobs[actual_job_id] = {
        "job_id": actual_job_id,
        "status": "pending",
        "progress": 0.0,
        "processed_seconds": 0.0,
        "total_seconds": 0.0,
        "subtitles_found": 0,
        "subtitles": [],
        "cancelled": False,
        "error": None
    }

    asyncio.create_task(
        asyncio.to_thread(
            _run_hardsub_ocr_worker,
            actual_job_id,
            resolved_path,
            roi,
            start_time,
            end_time,
            sample_fps,
            confidence_threshold,
            min_duration,
            auto_translate_to_khmer,
            translation_provider,
            gemini_api_key
        )
    )

    return actual_job_id
