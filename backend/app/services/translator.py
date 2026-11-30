import os
import json
import re
import httpx
import asyncio
from typing import List, Optional
from ..models.subtitle import SubtitleItem
from ..config import STORAGE_DIR

LANGUAGE_MAP = {
    "km": "Khmer",
    "en": "English",
    "zh": "Chinese (Simplified)",
    "vi": "Vietnamese",
    "th": "Thai",
    "ja": "Japanese",
    "ko": "Korean",
    "fr": "French",
    "es": "Spanish",
    "de": "German",
}

# ==================== Rule-based Khmer Dub-Fit Condenser ====================

KHMER_DUBFIT_PATTERNS = [
    # Strip leading literary question markers
    (r"^តើ\s*", ""),
    (r"([\.\?!,]\s*)តើ\s*", r"\1"),
    
    # Conversational phrasing replacements
    (r"កន្លែងដែលត្រូវទៅ", "ទៅណា"),
    (r"កន្លែងដែលខ្ញុំត្រូវទៅ", "កន្លែងខ្ញុំទៅ"),
    (r"កន្លែងដែលយើងត្រូវទៅ", "កន្លែងយើងទៅ"),
    (r"កន្លែងដែលខ្ញុំរស់នៅ", "កន្លែងខ្ញុំនៅ"),
    (r"អ្វីដែលខ្ញុំចង់និយាយ", "រឿងខ្ញុំចង់ប្រាប់"),
    (r"អ្វីដែលអ្នកចង់និយាយ", "រឿងឯងចង់ប្រាប់"),
    (r"អ្វីដែលឯងចង់និយាយ", "រឿងឯងចង់ប្រាប់"),
    
    # Common questions
    (r"អ្នកកំពុងធ្វើអ្វី\??", "ឯងធ្វើអីហ្នឹង?"),
    (r"ឯងកំពុងធ្វើអ្វី\??", "ឯងធ្វើអីហ្នឹង?"),
    (r"តើអ្នកកំពុងធ្វើអ្វី\??", "ឯងធ្វើអីហ្នឹង?"),
    (r"តើឯងកំពុងធ្វើអ្វី\??", "ឯងធ្វើអីហ្នឹង?"),
    (r"អ្នកសុខសប្បាយជាទេ\??", "សុខសប្បាយទេ?"),
    (r"អ្នកចង់បានអ្វី\??", "ចង់បានអី?"),
    (r"ឯងចង់បានអ្វី\??", "ចង់បានអី?"),
    (r"តើមានរឿងអ្វីកើតឡើង\??", "មានរឿងអី?"),
    (r"មានរឿងអ្វីកើតឡើង\??", "មានរឿងអី?"),
    (r"មានរឿងអ្វី\??", "មានរឿងអី?"),
    (r"តើឯងដឹងទេ\??", "ដឹងទេ?"),
    (r"តើអ្នកដឹងទេ\??", "ដឹងទេ?"),
    (r"តើអ្នកជានរណា\??", "អ្នកណាគេ?"),
    (r"តើឯងជានរណា\??", "ឯងជានរណា?"),
    (r"តើអ្នកមកពីណា\??", "មកពីណា?"),
    (r"តើឯងមកពីណា\??", "មកពីណា?"),
    (r"តើវាពិតជាមែនទេ\??", "ពិតមែនហ្ហេស?"),
    (r"តើអ្នកគិតយ៉ាងណាដែរ\??", "គិតថាម៉េចដែរ?"),
    (r"តើឯងគិតយ៉ាងណាដែរ\??", "គិតថាម៉េចដែរ?"),
    (r"តើលោកចង់មានន័យថាម៉េច\??", "ចង់មានន័យថាម៉េច?"),
    (r"តើឯងចង់មានន័យថាម៉េច\??", "ចង់មានន័យថាម៉េច?"),
    
    # Emotional & conversational expressions
    (r"ខ្ញុំស្ទើរតែមិនអាចរស់នៅបានទៀតទេ", "ខ្ញុំរស់សឹងមិនរួចផង"),
    (r"មិនអាចទទួលយកបានទេ", "ទទួលមិនបានទេ"),
    (r"សូមអភ័យទោស", "សុំទោស"),
    (r"សូមរង់ចាំបន្តិច", "ចាំបន្តិច"),
    (r"កុំបារម្ភអំពីវា", "កុំបារម្ភ"),
    (r"កុំបារម្ភអី", "កុំបារម្ភ"),
    (r"មិនមានបញ្ហាអ្វីទេ", "គ្មានបញ្ហាទេ"),
    (r"គ្មានបញ្ហាអ្វីទេ", "គ្មានបញ្ហាទេ"),
    (r"ជាការពិតណាស់", "ពិតមែនហើយ"),
    (r"ពិតជាអស្ចារ្យណាស់", "អស្ចារ្យមែន"),
    (r"ខ្ញុំមិនដឹងទេ", "អត់ដឹងទេ"),
    (r"ខ្ញុំមិនចង់បានទេ", "អត់ចង់បានទេ"),
    (r"ខ្ញុំមិនចង់ទៅទេ", "អត់ចង់ទៅទេ"),
    (r"ខ្ញុំមិនជឿទេ", "មិនជឿទេ"),
    (r"មិនអាចទៅរួចទេ", "ទៅមិនរួចទេ"),
    (r"មិនអាចទៅរួចឡើយ", "ទៅមិនរួចទេ"),
    (r"មិនមែនជាការពិតទេ", "មិនពិតទេ"),
    
    # Redundant formal particles
    (r"កំពុងតែ", "កំពុង"),
    (r"យ៉ាងណាដែរ", "ម៉េចដែរ"),
    (r"ដែរឬទេ\??", "ទេ?"),
    (r"ឬក៏អត់\??", "ឬអត់?"),
    (r"អំពីវា", ""),
]

def condense_khmer_dub_fit(text: str, duration_sec: float) -> str:
    """
    Condenses and tightens Khmer translated dialogue to fit the character's speaking time slot,
    avoiding overly long literal translations that overrun into subsequent lines.
    """
    if not text or not text.strip():
        return text

    condensed = text.strip()

    # Apply standard conversational contractions
    for pattern, replacement in KHMER_DUBFIT_PATTERNS:
        condensed = re.sub(pattern, replacement, condensed)

    # If slot is short (< 2.2 seconds), apply aggressive shortening
    if duration_sec > 0 and duration_sec < 2.2:
        # Strip remaining formal leading question particles
        condensed = re.sub(r"^តើ\s*", "", condensed)
        
        # Replace formal pronouns with movie dialog short forms if overly long
        if len(condensed) > 20:
            condensed = condensed.replace("អ្នកទាំងអស់គ្នា", "គ្នាឯង")
            condensed = condensed.replace("តើអ្នកណា", "អ្នកណា")
            condensed = condensed.replace("មិនអីទេ", "មិនអី")
            condensed = condensed.replace("ពិតប្រាកដណាស់", "ពិតមែន")
            condensed = condensed.replace("បាទ/ចាស", "បាទ")

    # Clean double spaces
    condensed = re.sub(r"\s+", " ", condensed).strip()
    return condensed

# ==================== Google Free Translation ====================

async def translate_text_google_free(text: str, source_lang: str = "auto", target_lang: str = "km") -> str:
    """Translates text using Google's public translation endpoint without API key"""
    if not text.strip():
        return ""
    
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
    }
    sl = source_lang if source_lang and source_lang != "auto" else "auto"

    for client_name in ["dict-chrome-ex", "gtx"]:
        try:
            url = "https://translate.googleapis.com/translate_a/single"
            params = {
                "client": client_name,
                "sl": sl,
                "tl": target_lang,
                "dt": "t",
                "q": text
            }
            async with httpx.AsyncClient(timeout=10.0, headers=headers) as client:
                resp = await client.get(url, params=params)
                if resp.status_code == 200:
                    data = resp.json()
                    translated_segments = [seg[0] for seg in data[0] if seg and seg[0]]
                    if translated_segments:
                        return "".join(translated_segments)
        except Exception:
            continue

    return text

async def translate_batch_google_free(
    items: List[SubtitleItem],
    source_lang: str = "auto",
    target_lang: str = "km",
    dub_fit: bool = True
) -> List[SubtitleItem]:
    """Translates items with rate-limited concurrent calls and optional Dub-Fit condensation"""
    sem = asyncio.Semaphore(5)

    async def translate_one(item: SubtitleItem):
        async with sem:
            translated = await translate_text_google_free(item.text, source_lang, target_lang)
            duration = max(0.5, (item.end_time or 0.0) - (item.start_time or 0.0))
            if dub_fit and target_lang == "km":
                translated = condense_khmer_dub_fit(translated, duration)
            item.translated_text = translated
            return item

    tasks = [translate_one(it.model_copy()) for it in items]
    return await asyncio.gather(*tasks)

def get_candidate_models() -> List[str]:
    base = [
        "gemini-3-flash-preview",
        "gemini-3.1-flash-lite-preview",
        "gemini-flash-latest",
        "gemini-1.5-flash-latest",
        "gemini-1.5-flash",
        "gemini-2.0-flash",
        "gemini-1.5-pro",
        "gemini-pro"
    ]
    try:
        settings_path = STORAGE_DIR / "settings.json"
        if settings_path.exists():
            with open(settings_path, "r", encoding="utf-8") as f:
                saved = json.load(f)
                discovered = saved.get("gemini_models", [])
                for sm in reversed(discovered):
                    if sm not in base:
                        base.insert(0, sm)
    except Exception:
        pass
    return base

async def translate_batch_gemini(
    items: List[SubtitleItem],
    source_lang: str = "auto",
    target_lang: str = "km",
    api_key: Optional[str] = None,
    dub_fit: bool = True,
    **kwargs
) -> List[SubtitleItem]:
    """Translates a batch of subtitle items with Gemini with Dub-Fit Lip-Sync timing awareness"""
    key = api_key or kwargs.get("gemini_api_key") or os.getenv("GEMINI_API_KEY")
    if not key:
        # Fallback to free Google Translate
        return await translate_batch_google_free(items, source_lang, target_lang, dub_fit=dub_fit)

    target_lang_name = LANGUAGE_MAP.get(target_lang, target_lang)

    # Prepare compact JSON payload with duration_sec for Dub-Fit timing match
    payload = []
    for it in items:
        dur = round(max(0.5, (it.end_time or 0.0) - (it.start_time or 0.0)), 2)
        payload.append({
            "id": it.id,
            "text": it.text,
            "duration_sec": dur
        })

    if dub_fit:
        prompt = f"""You are an award-winning movie dubbing adapter and subtitler specializing in Dub-Fit (Lip-Sync Timing adaptation).
Translate the following subtitle lines into natural, punchy, conversational {target_lang_name}.

CRITICAL DUB-FIT LIP-SYNC & DURATION RULES:
1. Each line includes "duration_sec" indicating how many seconds the actor speaks on screen.
2. Short lines (duration_sec < 1.8s): The translation MUST be concise and punchy (3 to 6 words) so the voice actor can finish speaking naturally without rushing or cutting into the next subtitle line.
3. Medium lines (1.8s - 3.2s): Keep sentences direct and conversational (5 to 9 words).
4. For Khmer: Drop formal bookish question markers like "តើ..." at sentence start, use realistic movie dialogue (e.g. use conversational "ឯង/ខ្ញុំ/គាត់/បង/អូន", shorten "កន្លែងដែលត្រូវទៅ" to "ទៅណា", "មិនអាចទទួលយកបានទេ" to "ទទួលមិនបានទេ").
5. Preserve the character's emotion, tone, humor, and dramatic rhythm.
6. Maintain exact IDs in valid JSON.

Input JSON:
{json.dumps(payload, ensure_ascii=False)}

Respond ONLY with valid JSON in this exact structure:
[
  {{"id": "...", "translated_text": "..."}}
]
"""
    else:
        prompt = f"""You are a professional movie and video subtitler.
Translate the following subtitle lines into natural, fluent {target_lang_name}.
Preserve tone, humor, cinematic rhythm, and keep subtitles concise.
Maintain the exact IDs in a valid JSON response array.

Input JSON:
{json.dumps(payload, ensure_ascii=False)}

Respond ONLY with valid JSON in this exact structure:
[
  {{"id": "...", "translated_text": "..."}}
]
"""

    headers = {"Content-Type": "application/json"}
    body = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"temperature": 0.25, "response_mime_type": "application/json"}
    }

    candidate_models = get_candidate_models()

    for api_ver in ["v1beta", "v1"]:
        for m in candidate_models:
            try:
                url = f"https://generativelanguage.googleapis.com/{api_ver}/models/{m}:generateContent?key={key}"
                async with httpx.AsyncClient(timeout=30.0) as client:
                    resp = await client.post(url, headers=headers, json=body)
                    if resp.status_code == 200:
                        result = resp.json()
                        raw_json = result["candidates"][0]["content"]["parts"][0]["text"]
                        translated_data = json.loads(raw_json)
                        lookup = {entry["id"]: entry["translated_text"] for entry in translated_data if "id" in entry}

                        copied = []
                        for it in items:
                            c = it.model_copy()
                            trans = lookup.get(c.id, c.text)
                            if dub_fit and target_lang == "km":
                                dur = max(0.5, (c.end_time or 0.0) - (c.start_time or 0.0))
                                trans = condense_khmer_dub_fit(trans, dur)
                            c.translated_text = trans
                            copied.append(c)
                        return copied
            except Exception as e:
                pass

    print("All Gemini models failed. Falling back to Google free translate.")
    return await translate_batch_google_free(items, source_lang, target_lang, dub_fit=dub_fit)

# ==================== Dedicated Dub-Fit Polish Engine ====================

async def polish_dub_fit_batch(
    items: List[SubtitleItem],
    target_lang: str = "km",
    api_key: Optional[str] = None
) -> List[SubtitleItem]:
    """
    Polishes existing translated text into concise, punchy Dub-Fit dialogue
    strictly timed to fit each line's duration_sec.
    Uses Gemini when key is available; falls back to algorithmic condensation rules.
    """
    if not items:
        return []

    key = api_key or os.getenv("GEMINI_API_KEY")
    if key:
        target_lang_name = LANGUAGE_MAP.get(target_lang, target_lang)
        payload = []
        for it in items:
            dur = round(max(0.5, (it.end_time or 0.0) - (it.start_time or 0.0)), 2)
            cur_text = it.translated_text or it.text
            payload.append({
                "id": it.id,
                "current_text": cur_text,
                "duration_sec": dur
            })

        prompt = f"""You are a master cinematic Dub-Fit dialogue editor for {target_lang_name} movie dubbing.
Your task is to refine and condense existing translated lines so they fit their exact speaking time slot ("duration_sec").

DUB-FIT RULES:
1. Lines with duration_sec < 2.0s: Drastically condense to 3-6 words maximum. Voice actors must be able to pronounce every syllable without speaking unnaturally fast or spilling into the next line.
2. Cut redundant words, formal intros ("តើ..."), bureaucratic phrasing ("កន្លែងដែលត្រូវទៅ" -> "ទៅណា"), and filler particles.
3. Keep the emotional intensity, natural cadence, and dramatic meaning intact.
4. If a line is already short and fits well, keep it.

Input JSON:
{json.dumps(payload, ensure_ascii=False)}

Respond ONLY with valid JSON in this exact structure:
[
  {{"id": "...", "polished_text": "..."}}
]
"""
        headers = {"Content-Type": "application/json"}
        body = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"temperature": 0.2, "response_mime_type": "application/json"}
        }

        candidate_models = get_candidate_models()
        for api_ver in ["v1beta", "v1"]:
            for m in candidate_models:
                try:
                    url = f"https://generativelanguage.googleapis.com/{api_ver}/models/{m}:generateContent?key={key}"
                    async with httpx.AsyncClient(timeout=25.0) as client:
                        resp = await client.post(url, headers=headers, json=body)
                        if resp.status_code == 200:
                            result = resp.json()
                            raw_json = result["candidates"][0]["content"]["parts"][0]["text"]
                            polished_data = json.loads(raw_json)
                            lookup = {entry["id"]: entry["polished_text"] for entry in polished_data if "id" in entry}

                            copied = []
                            for it in items:
                                c = it.model_copy()
                                dur = max(0.5, (c.end_time or 0.0) - (c.start_time or 0.0))
                                polished = lookup.get(c.id, c.translated_text or c.text)
                                if target_lang == "km":
                                    polished = condense_khmer_dub_fit(polished, dur)
                                c.translated_text = polished
                                copied.append(c)
                            return copied
                except Exception:
                    pass

    # Algorithmic fallback
    copied = []
    for it in items:
        c = it.model_copy()
        dur = max(0.5, (c.end_time or 0.0) - (c.start_time or 0.0))
        cur = c.translated_text or c.text
        if target_lang == "km":
            cur = condense_khmer_dub_fit(cur, dur)
        c.translated_text = cur
        copied.append(c)
    return copied

# ==================== Meta NLLB-200 100% Offline AI Translation ====================

NLLB_LANG_MAP = {
    "km": "khm_Khmr",
    "en": "eng_Latn",
    "zh": "zho_Hans",
    "vi": "vie_Latn",
    "th": "tha_Thai",
    "ja": "jpn_Jpan",
    "ko": "kor_Hang",
    "fr": "fra_Latn",
    "es": "spa_Latn",
    "de": "deu_Latn",
    "auto": "eng_Latn"
}

_NLLB_MODEL = None
_NLLB_TOKENIZER = None

def is_nllb_available() -> bool:
    """Checks if NLLB-200 model is cached locally on disk"""
    try:
        import os
        cache_dir = os.path.expanduser(r"~/.cache/huggingface/hub/models--facebook--nllb-200-distilled-600M")
        return os.path.exists(cache_dir)
    except Exception:
        return False

def get_nllb_model():
    """Lazy-loads Meta NLLB-200 distilled 600M model onto CPU or GPU"""
    global _NLLB_MODEL, _NLLB_TOKENIZER
    if _NLLB_MODEL is None or _NLLB_TOKENIZER is None:
        from transformers import AutoTokenizer, AutoModelForSeq2SeqLM
        model_id = "facebook/nllb-200-distilled-600M"
        print("Loading Meta NLLB-200 Offline Translation model...")
        _NLLB_TOKENIZER = AutoTokenizer.from_pretrained(model_id)
        _NLLB_MODEL = AutoModelForSeq2SeqLM.from_pretrained(model_id)
    return _NLLB_TOKENIZER, _NLLB_MODEL

def translate_batch_nllb_sync(
    texts: List[str],
    source_lang: str = "auto",
    target_lang: str = "km"
) -> List[str]:
    """Translates a batch of texts using NLLB-200 completely offline"""
    if not texts:
        return []
    import torch
    tokenizer, model = get_nllb_model()
    src_code = NLLB_LANG_MAP.get(source_lang, "eng_Latn")
    tgt_code = NLLB_LANG_MAP.get(target_lang, "khm_Khmr")

    tokenizer.src_lang = src_code
    forced_bos = tokenizer.convert_tokens_to_ids(tgt_code)

    results = []
    chunk_size = 8
    for i in range(0, len(texts), chunk_size):
        chunk = [t.strip() if t else "" for t in texts[i:i + chunk_size]]
        inputs = tokenizer(chunk, return_tensors="pt", padding=True, truncation=True, max_length=256)
        with torch.no_grad():
            outputs = model.generate(
                **inputs,
                forced_bos_token_id=forced_bos,
                max_length=256
            )
        decoded = tokenizer.batch_decode(outputs, skip_special_tokens=True)
        results.extend(decoded)
    return results

async def translate_batch_nllb_offline(
    items: List[SubtitleItem],
    source_lang: str = "auto",
    target_lang: str = "km",
    dub_fit: bool = True
) -> List[SubtitleItem]:
    """Asynchronous wrapper for NLLB-200 offline translation with optional Dub-Fit timing match"""
    loop = asyncio.get_event_loop()
    texts = [it.text for it in items]
    translated_texts = await loop.run_in_executor(None, translate_batch_nllb_sync, texts, source_lang, target_lang)

    copied = []
    for it, trans in zip(items, translated_texts):
        c = it.model_copy()
        raw = trans or c.text
        if dub_fit and target_lang == "km":
            dur = max(0.5, (c.end_time or 0.0) - (c.start_time or 0.0))
            raw = condense_khmer_dub_fit(raw, dur)
        c.translated_text = raw
        copied.append(c)
    return copied
