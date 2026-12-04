import os
import re
import asyncio
import inspect
import random
import unicodedata
import uuid
import subprocess
import aiohttp
import edge_tts
from pathlib import Path
from typing import List, Dict, Any, Optional

from ..config import AUDIO_CACHE_DIR, FFMPEG_PATH, FFPROBE_PATH, SUBPROCESS_FLAGS
from ..models.subtitle import SubtitleItem

CHINESE_CHAR_REGEX = re.compile(r'[\u4e00-\u9fff]')


def _has_speakable_text(text: str) -> bool:
    """Returns True if text contains at least one Unicode letter or digit."""
    return any(unicodedata.category(ch)[0] in ("L", "N") for ch in (text or ""))


def _cleanup_file(path: Path) -> None:
    """Removes empty or partial files left behind after failed TTS writes."""
    try:
        if path.exists():
            path.unlink()
    except Exception:
        pass


_COMMUNICATE_PARAMS = set(inspect.signature(edge_tts.Communicate.__init__).parameters)


def _build_communicate(
    text: str,
    voice: str,
    rate: str,
    pitch: str,
    volume: str,
    connector: Optional[Any] = None
) -> edge_tts.Communicate:
    """Creates an edge_tts.Communicate instance using 7.4.2+ resilience options when available."""
    kwargs: Dict[str, Any] = {
        "text": text,
        "voice": voice,
        "rate": rate,
        "pitch": pitch,
        "volume": volume,
    }
    if connector is not None and "connector" in _COMMUNICATE_PARAMS:
        kwargs["connector"] = connector
    if "connect_timeout" in _COMMUNICATE_PARAMS:
        kwargs["connect_timeout"] = 8
    if "receive_timeout" in _COMMUNICATE_PARAMS:
        kwargs["receive_timeout"] = 20
    if "max_retries" in _COMMUNICATE_PARAMS:
        kwargs["max_retries"] = 1
    if "retry_delay" in _COMMUNICATE_PARAMS:
        kwargs["retry_delay"] = 0.6
    return edge_tts.Communicate(**kwargs)

# Curated popular voices with readable labels
CURATED_VOICES = [
    # Khmer
    {"name": "km-KH-PisethNeural", "lang": "km-KH", "gender": "Male", "label": "Khmer - Piseth (Male)"},
    {"name": "km-KH-SreymomNeural", "lang": "km-KH", "gender": "Female", "label": "Khmer - Sreymom (Female)"},
    # English
    {"name": "en-US-GuyNeural", "lang": "en-US", "gender": "Male", "label": "English (US) - Guy (Male)"},
    {"name": "en-US-JennyNeural", "lang": "en-US", "gender": "Female", "label": "English (US) - Jenny (Female)"},
    {"name": "en-US-AriaNeural", "lang": "en-US", "gender": "Female", "label": "English (US) - Aria (Female)"},
    {"name": "en-GB-RyanNeural", "lang": "en-GB", "gender": "Male", "label": "English (UK) - Ryan (Male)"},
    {"name": "en-GB-SoniaNeural", "lang": "en-GB", "gender": "Female", "label": "English (UK) - Sonia (Female)"},
    # Chinese
    {"name": "zh-CN-XiaoxiaoNeural", "lang": "zh-CN", "gender": "Female", "label": "Chinese - Xiaoxiao (Female)"},
    {"name": "zh-CN-YunxiNeural", "lang": "zh-CN", "gender": "Male", "label": "Chinese - Yunxi (Male)"},
    {"name": "zh-CN-YunjianNeural", "lang": "zh-CN", "gender": "Male", "label": "Chinese - Yunjian (Sports/Fast Male)"},
    # Vietnamese
    {"name": "vi-VN-NamMinhNeural", "lang": "vi-VN", "gender": "Male", "label": "Vietnamese - Nam Minh (Male)"},
    {"name": "vi-VN-HoaiMyNeural", "lang": "vi-VN", "gender": "Female", "label": "Vietnamese - Hoai My (Female)"},
    # Thai
    {"name": "th-TH-NiwatNeural", "lang": "th-TH", "gender": "Male", "label": "Thai - Niwat (Male)"},
    {"name": "th-TH-PremwadeeNeural", "lang": "th-TH", "gender": "Female", "label": "Thai - Premwadee (Female)"},
    # Japanese
    {"name": "ja-JP-NanamiNeural", "lang": "ja-JP", "gender": "Female", "label": "Japanese - Nanami (Female)"},
    {"name": "ja-JP-KeitaNeural", "lang": "ja-JP", "gender": "Male", "label": "Japanese - Keita (Male)"},
    # Korean
    {"name": "ko-KR-SunHiNeural", "lang": "ko-KR", "gender": "Female", "label": "Korean - Sun-Hi (Female)"},
    {"name": "ko-KR-InJoonNeural", "lang": "ko-KR", "gender": "Male", "label": "Korean - InJoon (Male)"},
    # French & Spanish
    {"name": "fr-FR-HenriNeural", "lang": "fr-FR", "gender": "Male", "label": "French - Henri (Male)"},
    {"name": "es-ES-AlvaroNeural", "lang": "es-ES", "gender": "Male", "label": "Spanish - Alvaro (Male)"},
]

# Multi-Voice Character Profiles with Pitch Shifting & Speech Rate Modulation
VOICE_PROFILES = {
    "Male": {
        "voice": "km-KH-PisethNeural",
        "pitch": "+0Hz",
        "rate": "+0%",
        "gender": "Male",
        "label": "Piseth (Male)"
    },
    "Female": {
        "voice": "km-KH-SreymomNeural",
        "pitch": "+0Hz",
        "rate": "+0%",
        "gender": "Female",
        "label": "Sreymom (Female)"
    },
    "Elder_Male": {
        "voice": "km-KH-PisethNeural",
        "pitch": "-14Hz",
        "rate": "-8%",
        "gender": "Male",
        "label": "Elder Male (លោកតា)"
    },
    "Elder_Female": {
        "voice": "km-KH-SreymomNeural",
        "pitch": "-8Hz",
        "rate": "-8%",
        "gender": "Female",
        "label": "Elder Female (លោកយាយ)"
    },
    "Child": {
        "voice": "km-KH-SreymomNeural",
        "pitch": "+26Hz",
        "rate": "+10%",
        "gender": "Female",
        "label": "Child (កូនក្មេង)"
    },
    "Deep_Villain": {
        "voice": "km-KH-PisethNeural",
        "pitch": "-24Hz",
        "rate": "-4%",
        "gender": "Male",
        "label": "Deep Villain (តួអង្គកាច)"
    }
}

async def get_all_voices() -> List[Dict[str, Any]]:
    """Returns curated list and dynamically queries edge-tts if needed"""
    try:
        raw_voices = await edge_tts.list_voices()
        formatted = []
        for v in raw_voices:
            formatted.append({
                "name": v["ShortName"],
                "lang": v["Locale"],
                "gender": v["Gender"],
                "label": f"{v['Locale']} - {v['ShortName'].split('-')[-1].replace('Neural', '')} ({v['Gender']})"
            })
        return formatted if formatted else CURATED_VOICES
    except Exception:
        return CURATED_VOICES

def get_audio_duration(file_path: str) -> float:
    """Uses ffprobe to inspect exact duration in seconds"""
    try:
        cmd = [
            FFPROBE_PATH,
            "-v", "error",
            "-show_entries", "format=duration",
            "-of", "default=noprint_wrappers=1:nokey=1",
            file_path
        ]
        result = subprocess.run(
            cmd,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            check=True,
            creationflags=SUBPROCESS_FLAGS
        )
        return float(result.stdout.strip())
    except Exception:
        return 0.0

def time_stretch_audio(input_file: str, output_file: str, tempo_ratio: float) -> bool:
    """Uses FFmpeg atempo filter to accelerate audio without changing pitch"""
    try:
        # atempo in FFmpeg supports values between 0.5 and 2.0 per filter stage
        # Build filter chain if tempo_ratio > 2.0
        filters = []
        rem = tempo_ratio
        while rem > 2.0:
            filters.append("atempo=2.0")
            rem /= 2.0
        filters.append(f"atempo={rem:.3f}")
        filter_str = ",".join(filters)

        cmd = [
            FFMPEG_PATH, "-y",
            "-i", input_file,
            "-filter:a", filter_str,
            "-threads", "0",
            "-vn",
            output_file
        ]
        subprocess.run(
            cmd,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            check=True,
            creationflags=SUBPROCESS_FLAGS
        )
        return True
    except Exception as e:
        print(f"Error time-stretching audio: {e}")
        return False

# ==================== Google Translate TTS Fallback (online, no API key) ====================

def _gtts_language_code(voice: Optional[str]) -> str:
    """Maps an Edge-TTS voice name to a Google-TTS language code."""
    try:
        from gtts.lang import tts_langs
        supported = tts_langs()
    except Exception:
        supported = {"km": 1, "en": 1, "zh-CN": 1, "vi": 1, "th": 1, "ja": 1, "ko": 1, "fr": 1, "es": 1}

    parts = (voice or "km-KH").split("-")
    full_code = "-".join(parts[:2]) if len(parts) >= 2 else parts[0]
    primary_code = parts[0]

    if full_code in supported:
        return full_code
    if primary_code in supported:
        return primary_code
    return "km"


def generate_speech_gtts_sync(text: str, output_path: str, voice: Optional[str] = None) -> bool:
    """
    Emergency fallback when Edge-TTS is disconnected/rate-limited.
    Uses Google Translate's public TTS endpoint (gTTS), which supports Khmer and most languages.
    """
    try:
        from gtts import gTTS
        lang = _gtts_language_code(voice)
        gTTS(text=text, lang=lang, slow=False).save(output_path)
        return os.path.exists(output_path) and os.path.getsize(output_path) > 512
    except Exception as exc:
        print(f"Notice: Google-TTS fallback failed ({type(exc).__name__}: {exc})")
        try:
            if os.path.exists(output_path):
                os.remove(output_path)
        except Exception:
            pass
        return False


# ==================== Meta MMS-TTS Khmer 100% Offline Engine ====================

_MMS_KHM_MODEL = None
_MMS_KHM_TOKENIZER = None

def is_mms_khmer_available() -> bool:
    """Checks if MMS-TTS Khmer model is cached locally on disk"""
    try:
        cache_dir = os.path.expanduser(r"~/.cache/huggingface/hub/models--facebook--mms-tts-khm")
        return os.path.exists(cache_dir)
    except Exception:
        return False

def get_mms_khmer_model():
    """Lazy-loads Meta MMS-TTS Khmer VITS model onto CPU or GPU"""
    global _MMS_KHM_MODEL, _MMS_KHM_TOKENIZER
    if _MMS_KHM_MODEL is None or _MMS_KHM_TOKENIZER is None:
        from transformers import VitsModel, AutoTokenizer
        model_id = "facebook/mms-tts-khm"
        print("Loading Meta MMS-TTS Khmer Offline Voice model...")
        _MMS_KHM_TOKENIZER = AutoTokenizer.from_pretrained(model_id)
        _MMS_KHM_MODEL = VitsModel.from_pretrained(model_id)
    return _MMS_KHM_TOKENIZER, _MMS_KHM_MODEL

def generate_speech_mms_khmer_sync(
    text: str,
    output_path: str,
    gender: str = "Female"
) -> bool:
    """Generates Khmer speech offline using Meta MMS-TTS VITS with gender pitch modulation"""
    import torch
    import soundfile as sf
    clean_text = text.strip()
    if not clean_text:
        return False

    tokenizer, model = get_mms_khmer_model()
    inputs = tokenizer(clean_text, return_tensors="pt")
    with torch.no_grad():
        output = model(**inputs).waveform
    waveform = output.squeeze().cpu().numpy()
    sr = getattr(model.config, "sampling_rate", 16000)

    # Temporary raw WAV output
    temp_raw = output_path + ".tmp.wav"
    sf.write(temp_raw, waveform, sr)

    # Format pitch based on gender profile (Male: deeper masculine voice; Female: natural voice)
    if gender == "Male":
        pitch_filter = f"asetrate={int(sr * 0.90)},atempo=1.11,aresample={sr},equalizer=f=160:t=q:w=1:g=3"
    else:
        pitch_filter = f"aresample={sr}"

    cmd = [
        FFMPEG_PATH, "-y",
        "-i", temp_raw,
        "-af", pitch_filter,
        "-threads", "0",
        "-vn",
        output_path
    ]
    try:
        subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=True, creationflags=SUBPROCESS_FLAGS)
        if os.path.exists(temp_raw):
            try:
                os.remove(temp_raw)
            except Exception:
                pass
        return True
    except Exception as e:
        print(f"Notice: MMS pitch filter fallback ({e})")
        if os.path.exists(temp_raw):
            if os.path.exists(output_path):
                try:
                    os.remove(output_path)
                except Exception:
                    pass
            os.rename(temp_raw, output_path)
        return True

async def generate_speech_for_text(
    text: str,
    voice: str = "km-KH-PisethNeural",
    rate: str = "+0%",
    pitch: str = "+0Hz",
    volume: str = "+0%",
    target_duration: Optional[float] = None,
    auto_fit: bool = True,
    custom_speed: Optional[float] = None,
    engine: str = "edge-tts",
    gender: str = "Female",
    connector: Optional[Any] = None
) -> Dict[str, Any]:
    """Generates audio via Edge-TTS or Meta MMS-TTS Khmer (offline) with auto fallback"""
    unique_id = str(uuid.uuid4())[:10]
    raw_filename = f"tts_raw_{unique_id}.mp3"
    raw_path = AUDIO_CACHE_DIR / raw_filename

    clean_text = text.strip()
    # Remove special quotes and invisible control characters that can cause Edge-TTS WebSocket drops
    clean_text = re.sub(r'[《》“”"\'…—•\u200b\u200c\ufeff]', ' ', clean_text)
    clean_text = re.sub(r'\s+', ' ', clean_text).strip()
    if not _has_speakable_text(clean_text):
        raise ValueError("Subtitle text has no speakable characters.")

    # Resolve character voice profile if gender is specified (Elder Male, Grandma, Child, Villain, etc.)
    if gender in VOICE_PROFILES:
        prof = VOICE_PROFILES[gender]
        if pitch in ["+0Hz", "0Hz", ""]:
            pitch = prof["pitch"]
        if rate in ["+0%", "0%", ""]:
            rate = prof["rate"]
        if not voice or voice in ["km-KH-PisethNeural", "km-KH-SreymomNeural"]:
            voice = prof["voice"]

    generated_offline = False
    active_engine = "edge-tts"

    # 1. If explicit MMS offline engine requested, run Meta MMS Khmer only if locally cached
    if engine in ["mms-offline", "offline", "mms"]:
        if not is_mms_khmer_available():
            raise RuntimeError("Offline Meta MMS model is not installed locally. Please use online Edge-TTS voice (Piseth / Sreymom).")
        loop = asyncio.get_event_loop()
        await loop.run_in_executor(None, generate_speech_mms_khmer_sync, clean_text, str(raw_path), gender)
        generated_offline = True
        active_engine = "mms-offline"
    else:
        # 2. Online Edge-TTS with Auto-Retry & Resilient Connection Handling
        edge_ok = False
        last_error = None
        max_attempts = 5

        for attempt in range(max_attempts):
            # Fall back to neutral rate/pitch on retries in case modulation triggers handshake drops
            cur_rate = rate if attempt == 0 else "+0%"
            cur_pitch = pitch if attempt == 0 else "+0Hz"
            try:
                communicate = _build_communicate(
                    text=clean_text,
                    voice=voice,
                    rate=cur_rate,
                    pitch=cur_pitch,
                    volume=volume,
                    connector=connector
                )
                # Allow enough window for edge-tts internal retry while still preventing stalled sockets
                await asyncio.wait_for(communicate.save(str(raw_path)), timeout=22.0)
                if not raw_path.exists() or raw_path.stat().st_size == 0:
                    raise RuntimeError("Edge-TTS produced an empty audio file")
                edge_ok = True
                break
            except (asyncio.TimeoutError, TimeoutError) as te:
                last_error = te
                _cleanup_file(raw_path)
                print(f"Notice: Edge-TTS line timeout (attempt {attempt + 1}/{max_attempts}) for '{clean_text[:20]}...', retrying...")
            except Exception as e:
                last_error = e
                _cleanup_file(raw_path)
                print(f"Notice: Edge-TTS attempt {attempt + 1}/{max_attempts} failed ({type(e).__name__}: {e}), retrying...")

            if attempt < max_attempts - 1:
                delay = min(0.6 * (1.5 ** attempt) + random.uniform(0.1, 0.4), 4.0)
                await asyncio.sleep(delay)

        # 3. Edge-TTS disconnected / rate-limited: try Google Translate TTS (different provider), then local MMS.
        active_engine = "edge-tts"
        if not edge_ok:
            print(f"Notice: Edge-TTS failed ({last_error}), trying Google Translate TTS fallback...")
            try:
                loop = asyncio.get_event_loop()
                gtts_ok = await loop.run_in_executor(
                    None, generate_speech_gtts_sync, clean_text, str(raw_path), voice
                )
                if gtts_ok:
                    edge_ok = True
                    active_engine = "google-tts"
                    generated_offline = False
            except Exception as gtts_err:
                _cleanup_file(raw_path)
                print(f"Google-TTS fallback error: {gtts_err}")

        if not edge_ok and "km-KH" in (voice or "") and is_mms_khmer_available():
            print(f"Notice: Switching to local Meta MMS-TTS Khmer offline engine...")
            try:
                loop = asyncio.get_event_loop()
                await loop.run_in_executor(None, generate_speech_mms_khmer_sync, clean_text, str(raw_path), gender)
                generated_offline = True
                active_engine = "mms-offline"
                edge_ok = True
            except Exception as mms_err:
                _cleanup_file(raw_path)
                print(f"Offline MMS fallback error: {mms_err}")

        if not edge_ok:
            _cleanup_file(raw_path)
            raise RuntimeError(
                f"All TTS providers failed. Edge-TTS: {last_error}. "
                "Please check your internet connection or switch TTS engine."
            )

    duration = get_audio_duration(str(raw_path))
    final_filename = raw_filename
    final_path = raw_path
    is_exceeded = False
    effective_speed = 1.0

    if custom_speed and abs(custom_speed - 1.0) > 0.05:
        stretched_filename = f"tts_spd_{unique_id}.mp3"
        stretched_path = AUDIO_CACHE_DIR / stretched_filename
        if time_stretch_audio(str(raw_path), str(stretched_path), custom_speed):
            final_filename = stretched_filename
            final_path = stretched_path
            duration = get_audio_duration(str(final_path))
            effective_speed = round(custom_speed, 1)
    elif target_duration and target_duration > 0.1:
        if duration > target_duration:
            is_exceeded = True
            if auto_fit:
                # Dynamic Lip-Sync Auto-Fit: accelerate tempo up to 1.48x so speech naturally fits the character's speaking window
                tempo = min(duration / target_duration, 1.48)
                if tempo > 1.04:
                    stretched_filename = f"tts_fit_{unique_id}.mp3"
                    stretched_path = AUDIO_CACHE_DIR / stretched_filename
                    if time_stretch_audio(str(raw_path), str(stretched_path), tempo):
                        final_filename = stretched_filename
                        final_path = stretched_path
                        duration = get_audio_duration(str(final_path))
                        # Only clear exceeded if audio actually fits within target slot (+0.2s margin)
                        is_exceeded = (duration > (target_duration + 0.2))
                        effective_speed = round(tempo, 2)

    return {
        "audio_filename": final_filename,
        "audio_url": f"/api/audio/{final_filename}",
        "duration": round(duration, 3),
        "is_duration_exceeded": is_exceeded,
        "speed": effective_speed,
        "engine": active_engine
    }

async def generate_batch_tts(
    items: Any,
    use_translation: bool = True,
    voice: Optional[str] = None,
    voice_male: str = "km-KH-PisethNeural",
    voice_female: str = "km-KH-SreymomNeural",
    rate: str = "+0%",
    pitch: str = "+0Hz",
    volume: str = "+0%",
    auto_fit: bool = True,
    engine: str = "edge-tts"
) -> List[SubtitleItem]:
    """Generates TTS for items using their gender profile (Male/Female) with Edge-TTS or Meta MMS Khmer offline"""
    if hasattr(items, "items"):
        req = items
        items = req.items
        use_translation = getattr(req, "use_translation", use_translation)
        voice_male = getattr(req, "voice_male", voice_male)
        voice_female = getattr(req, "voice_female", voice_female)
        rate = getattr(req, "rate", rate)
        pitch = getattr(req, "pitch", pitch)
        volume = getattr(req, "volume", volume)
        auto_fit = getattr(req, "auto_fit", auto_fit)
        engine = getattr(req, "engine", engine) or engine

    # 1. If translation is enabled, ensure any items without translated_text get translated to Khmer first!
    if use_translation:
        untranslated = [
            it for it in items
            if not (it.translated_text and str(it.translated_text).strip())
            and (it.text and str(it.text).strip())
        ]
        if untranslated:
            try:
                from .translator import translate_batch_google_free, translate_batch_nllb_offline
                if engine in ["mms-offline", "offline", "mms"]:
                    print(f"Notice: translating {len(untranslated)} items via Meta NLLB-200 Offline before TTS...")
                    translated = await translate_batch_nllb_offline(items=untranslated, source_lang="auto", target_lang="km")
                else:
                    try:
                        translated = await translate_batch_google_free(
                            items=untranslated,
                            source_lang="auto",
                            target_lang="km"
                        )
                    except Exception:
                        print("Google translate unavailable, falling back to Meta NLLB-200 offline...")
                        translated = await translate_batch_nllb_offline(items=untranslated, source_lang="auto", target_lang="km")

                lookup = {it.id: it.translated_text for it in translated if it.translated_text}
                for it in items:
                    if it.id in lookup and not it.translated_text:
                        it.translated_text = lookup[it.id]
            except Exception as trans_err:
                print(f"Notice: pre-TTS translation error: {trans_err}")

    sem = asyncio.Semaphore(2)

    async def run_batch_with_connector(shared_connector: Optional[Any]):
        async def process_item(item: SubtitleItem):
            async with sem:
                # Pacing between lines to prevent Microsoft WebSocket rate-limiting and WinError 10054
                await asyncio.sleep(0.28)

                # Pick voice based on item character profile
                item_gender = getattr(item, "gender", None) or "Female"
                prof = VOICE_PROFILES.get(item_gender, VOICE_PROFILES.get("Female"))

                selected_voice = voice
                if not selected_voice:
                    if item_gender in VOICE_PROFILES:
                        selected_voice = prof["voice"]
                    else:
                        selected_voice = voice_male if item_gender == "Male" else voice_female

                # Modulate pitch and rate for character profile
                item_pitch = pitch if pitch not in ["+0Hz", "0Hz", ""] else (prof["pitch"] if prof else "+0Hz")
                item_rate = rate if rate not in ["+0%", "0%", ""] else (prof["rate"] if prof else "+0%")

                speech_text = (item.translated_text if (use_translation and item.translated_text) else item.text) or ""

                # Safety fallback: If target voice is Khmer (km-KH) but text has Chinese characters that cause Edge-TTS to abort
                if "km-KH" in (selected_voice or "") and CHINESE_CHAR_REGEX.search(speech_text):
                    try:
                        from .translator import translate_text_google_free
                        translated_kh = await translate_text_google_free(speech_text, source_lang="auto", target_lang="km")
                        if translated_kh and translated_kh.strip():
                            speech_text = translated_kh
                            item.translated_text = translated_kh
                    except Exception as t_err:
                        print(f"Notice: single fallback translation error: {t_err}")

                if not _has_speakable_text(speech_text):
                    item.audio_status = "idle"
                    return item

                sub_duration = max(item.end_time - item.start_time, 0.5)
                custom_spd = item.speed if (item.speed and abs(item.speed - 1.0) > 0.05) else None
                try:
                    res = await generate_speech_for_text(
                        text=speech_text,
                        voice=selected_voice,
                        rate=item_rate,
                        pitch=item_pitch,
                        volume=volume,
                        target_duration=sub_duration,
                        auto_fit=auto_fit,
                        custom_speed=custom_spd,
                        engine=engine,
                        gender=item_gender,
                        connector=shared_connector
                    )
                    item.audio_url = res["audio_url"]
                    item.audio_duration = res["duration"]
                    item.base_audio_duration = res["duration"]
                    item.audio_start = item.start_time
                    item.audio_end = round(item.start_time + res["duration"], 2)
                    item.is_duration_exceeded = res["is_duration_exceeded"]
                    item.speed = res.get("speed", 1.0)
                    item.audio_status = "ready"
                    item.audio_engine = res.get("engine") or (
                        "mms-offline" if engine in ["mms-offline", "offline", "mms"] else "edge-tts"
                    )
                    item.audio_error = None
                except Exception as e:
                    print(f"Error generating TTS for item #{item.index}: {e}")
                    item.audio_status = "error"
                    item.audio_error = str(e)
                return item

        tasks = [process_item(it.model_copy()) for it in items]
        return await asyncio.gather(*tasks)

    if engine in ["mms-offline", "offline", "mms"]:
        results = await run_batch_with_connector(None)
    else:
        async with aiohttp.TCPConnector(limit=4, ttl_dns_cache=300) as batch_connector:
            results = await run_batch_with_connector(batch_connector)

    # Strict Lip-Sync: Ensure each voice starts on time with the character on screen
    for it in results:
        if it.audio_url and it.audio_status == "ready" and it.audio_duration:
            it.audio_start = it.start_time
            it.audio_end = round(it.start_time + it.audio_duration, 2)

    return results

# ==================== Auto Pitch-Preserved Speed-Stretch Engine ====================

def auto_speed_fit_single_sync(
    audio_path: str,
    target_duration: float,
    max_tempo: float = 1.45
) -> Optional[Dict[str, Any]]:
    """
    Time-stretches an existing TTS audio file using FFmpeg atempo (pitch-preserved)
    so its speaking duration fits within target_duration.
    Clamps maximum tempo to 1.45x to preserve natural human voice quality.
    """
    if not os.path.exists(audio_path):
        return None
    cur_dur = get_audio_duration(audio_path)
    if cur_dur <= 0.05 or target_duration <= 0.05:
        return None

    needed_tempo = cur_dur / target_duration
    if needed_tempo <= 1.02:
        return {
            "duration": cur_dur,
            "speed": 1.0,
            "is_duration_exceeded": False
        }

    clamped_tempo = min(needed_tempo, max_tempo)
    unique_id = str(uuid.uuid4())[:10]
    stretched_filename = f"tts_fit_{unique_id}.mp3"
    stretched_path = AUDIO_CACHE_DIR / stretched_filename

    if time_stretch_audio(audio_path, str(stretched_path), clamped_tempo):
        new_dur = get_audio_duration(str(stretched_path))
        is_exceeded = (new_dur > (target_duration + 0.15))
        return {
            "audio_filename": stretched_filename,
            "audio_url": f"/api/audio/{stretched_filename}",
            "duration": round(new_dur, 3),
            "speed": round(clamped_tempo, 2),
            "is_duration_exceeded": is_exceeded
        }
    return None

async def auto_speed_fit_batch(
    items: List[SubtitleItem],
    max_tempo: float = 1.45,
    min_slot_duration: float = 0.4
) -> List[SubtitleItem]:
    """
    Iterates over subtitle items and accelerates clips that exceed their subtitle duration,
    preserving voice pitch and lip-sync alignment without re-synthesizing TTS from scratch.
    Ensures strict lip-sync alignment by anchoring audio_start to start_time.
    """
    loop = asyncio.get_event_loop()

    def process_item_fit(it: SubtitleItem) -> SubtitleItem:
        c = it.model_copy()
        if not c.audio_url or c.audio_status != "ready":
            return c

        target_dur = max((c.end_time or 0.0) - (c.start_time or 0.0), min_slot_duration)
        cur_dur = c.audio_duration or 0.0

        # Only stretch if duration exceeds target slot by more than 0.05s
        if cur_dur > (target_dur + 0.05):
            fname = Path(c.audio_url).name
            input_file = str(AUDIO_CACHE_DIR / fname)
            res = auto_speed_fit_single_sync(input_file, target_dur, max_tempo=max_tempo)
            if res and "audio_url" in res:
                c.audio_url = res["audio_url"]
                c.audio_duration = res["duration"]
                c.audio_start = c.start_time
                c.audio_end = round(c.start_time + res["duration"], 2)
                c.speed = res["speed"]
                c.is_duration_exceeded = res["is_duration_exceeded"]
        return c

    tasks = [loop.run_in_executor(None, process_item_fit, it) for it in items]
    return await asyncio.gather(*tasks)

