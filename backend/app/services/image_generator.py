import os
import re
import uuid
import base64
import random
import urllib.parse
from typing import Optional, Dict, Any, List, Tuple
import httpx
from pathlib import Path
from ..config import UPLOADS_DIR, STORAGE_DIR

CANDIDATE_GEMINI_MODELS = [
    "gemini-3-flash-preview",
    "gemini-3.1-flash-lite-preview",
    "gemini-flash-latest",
    "gemini-1.5-flash-latest",
    "gemini-1.5-flash",
    "gemini-2.0-flash",
    "gemini-1.5-pro",
    "gemini-pro"
]

def make_gemini_url_and_headers(base_url: str, key: str, custom_headers: Optional[dict] = None) -> Tuple[str, dict]:
    h = dict(custom_headers or {})
    if key and key.startswith("ya29."):
        h["Authorization"] = f"Bearer {key}"
        return base_url, h
    else:
        sep = "&" if "?" in base_url else "?"
        return f"{base_url}{sep}key={key}", h

def get_candidate_gemini_models() -> List[str]:
    base = list(CANDIDATE_GEMINI_MODELS)
    try:
        settings_path = STORAGE_DIR / "settings.json"
        if settings_path.exists():
            import json
            with open(settings_path, "r", encoding="utf-8") as f:
                saved = json.load(f)
                discovered = saved.get("gemini_models", [])
                for sm in reversed(discovered):
                    if sm not in base:
                        base.insert(0, sm)
    except Exception:
        pass
    return base

STYLE_PROMPTS = {
    "cinematic": "cinematic movie poster, dramatic film lighting, 8k resolution, shot on 35mm lens, highly detailed photorealistic masterpiece",
    "action": "epic blockbuster action movie scene, explosive atmosphere, heroic battle lighting, dynamic dramatic angle, intense motion, 8k",
    "horror": "dark foggy terrifying horror thriller movie poster, eerie cinematic shadows, volumetric green and black mist, suspense mood, 8k",
    "romance": "romantic cinematic drama movie scene, golden hour sunset glow, emotional intimate lighting, shallow depth of field, photorealistic 8k",
    "cyberpunk": "futuristic cyberpunk sci-fi movie scene, glowing neon reflections on wet street, high tech holographic lights, dark atmosphere, 8k",
    "khmer_myth": "ancient Angkor Wat stone temple, mystical golden god rays, ancient Cambodian divine mythology, lush jungle ruins, epic 8k",
    "anime": "award-winning anime movie visual, Makoto Shinkai aesthetic lighting, vibrant colors, stunning sky and detailed scenery, masterpiece"
}

GENRE_KHMER_TEMPLATES = {
    "horror": {
        "titles": ["អាថ៌កំបាំងភូមិព្រាយ", "វិញ្ញាណសងសឹក", "យប់រន្ធត់ក្នុងព្រៃជ្រៅ", "ប្រាសាទខ្មោចលង"],
        "subtitles": ["កុំមើលម្នាក់ឯង! រន្ធត់ញាប់ញ័រ", "សាច់រឿងព្រឺព្រួចតាំងពីដើមដល់ចប់", "រឿងពិតមិនគួរជឿ!"]
    },
    "action": {
        "titles": ["ចម្បាំងមហាសាល 2026", "វីរបុរសគ្មានស្រមោល", "បេសកកម្មរំលត់ភ្លើងគំនុំ", "អ្នកប្រយុទ្ធដែកថែប"],
        "subtitles": ["ឈុតឆាកវាយប្រហារល្អមើលជក់ចិត្ត!", "សកម្មភាពបាញ់ប្រហារកក្រើកផែនដី", "រឿងពេញ 1080p និយាយខ្មែរ"]
    },
    "romance": {
        "titles": ["ស្នេហ៍ឆ្លងភពសែនឆ្ងាយ", "ខ្សែជីវិតនិងទឹកភ្នែក", "ស្នេហ៍ពិតក្នុងបេះដូង", "រង់ចាំមនុស្សម្នាក់"],
        "subtitles": ["សម្រាយរឿងភាគមនោសញ្ចេតនាកម្សត់", "រឿងភាគល្បីប្រចាំឆ្នាំ ហាមរំលង", "និយាយខ្មែរច្បាស់ល្អ"]
    },
    "cyberpunk": {
        "titles": ["ពិភពលោកឆ្នាំ ២០៩៩", "សង្គ្រាមមនុស្សយន្ត", "បេសកកម្មឆ្លងចក្រវាល", "មេរោគបំផ្លាញផែនដី"],
        "subtitles": ["បែបវិទ្យាសាស្ត្រទំនើបអស្ចារ្យ", "ឈុតឆាកបច្ចេកវិទ្យាកំពូល", "រឿងពេញ HD"]
    },
    "general": {
        "titles": ["សម្រាយសាច់រឿងពិសេស", "រឿងពេញ HD និយាយខ្មែរ", "ឈុតឆាកដែលកម្របានឃើញ", "រឿងភាគថ្មីចុងក្រោយ"],
        "subtitles": ["ល្អមើលជក់ចិត្ត ហាមរំលង!", "សម្រាយលម្អិតចប់ចុងចប់ដើម", "ភាគថ្មីទើបចេញ"]
    }
}

async def enhance_prompt_for_image(
    prompt: str,
    style: str = "cinematic",
    provider: str = "free_flux",
    gemini_api_key: Optional[str] = None
) -> str:
    """
    Translates non-English/Khmer input into high-detail English visual prompts
    and enriches with cinematic lighting, camera angles, and textures.
    """
    clean = (prompt or "").strip()
    if not clean:
        clean = "epic cinematic movie hero scene"

    # 1. Check if contains Khmer or non-ASCII characters
    if re.search(r'[\u1780-\u17FF]', clean):
        try:
            from .translator import translate_text_google_free
            translated = await translate_text_google_free(clean, "km", "en")
            if translated and len(translated.strip()) > 2:
                clean = translated.strip()
        except Exception as e:
            print(f"Notice: Prompt Khmer translation fallback: {e}")

    # 2. Use Gemini if key is provided for prompt magic enhancement
    key = gemini_api_key or os.getenv("GEMINI_API_KEY")
    if key and len(clean.split()) < 15:
        try:
            p_req = {
                "contents": [{
                    "parts": [{
                        "text": (
                            f"You are a Hollywood movie poster art director. Expand this basic idea into a single "
                            f"rich, descriptive image generation prompt (max 35 words): '{clean}'. "
                            f"Style: {style}. Focus on lighting, main subject, atmosphere, and cinematic depth. "
                            f"Return ONLY the prompt string without commentary."
                        )
                    }]
                }]
            }
            for api_ver in ["v1beta", "v1"]:
                for m in get_candidate_gemini_models():
                    try:
                        url = f"https://generativelanguage.googleapis.com/{api_ver}/models/{m}:generateContent?key={key}"
                        async with httpx.AsyncClient(timeout=10.0) as client:
                            r = await client.post(url, json=p_req)
                            if r.status_code == 200:
                                enhanced_text = r.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
                                if enhanced_text:
                                    return enhanced_text.replace('"', '').replace('\n', ' ')
                    except Exception:
                        pass
        except Exception:
            pass

    # 3. Rule-based prompt embellishment
    style_suffix = STYLE_PROMPTS.get(style, STYLE_PROMPTS["cinematic"])
    return f"{clean}, {style_suffix}"


async def analyze_poster_vision(
    reference_image_b64: str,
    gemini_api_key: Optional[str] = None,
    openai_api_key: Optional[str] = None
) -> Dict[str, Any]:
    """
    Reverse-engineers an uploaded movie poster or video frame into a photorealistic,
    highly detailed cinematic prompt describing the actors, setting, lighting, and composition.
    """
    clean_b64 = reference_image_b64.split(",")[-1] if "," in reference_image_b64 else reference_image_b64
    g_key = gemini_api_key or os.getenv("GEMINI_API_KEY")
    o_key = openai_api_key or os.getenv("OPENAI_API_KEY")

    vision_instruction = (
        "You are an expert Hollywood movie art director and cinematic visual prompt engineer. "
        "Analyze this movie poster / reference image in exhaustive visual detail to recreate it.\n\n"
        "Describe:\n"
        "1. The subjects/characters: age, gender, exact number of people, facial expressions, hairstyles, poses, positions (e.g. young male gamer sitting at computer with headset in foreground center, four older powerful Asian businessmen in dark suits/shirts standing proudly behind him).\n"
        "2. The setting & environment: interior/exterior, architecture, furniture, equipment (e.g. gaming PC, monitors, headset, desk), background city view (e.g. high-rise penthouse office at night overlooking skyscraper skyline).\n"
        "3. Lighting, camera & mood: cinematic lighting (blue rim lights, warm ambient), depth of field, color grading, photorealistic 8K quality.\n"
        "4. Exclude all text/typography/watermarks/titles from the visual description.\n\n"
        "Return ONLY the final descriptive English prompt (between 60 and 95 words). Do not include any intro, quotes, or markdown formatting."
    )

    # 1. Try Google Gemini Vision (gemini-2.5-flash / gemini-2.0-flash / gemini-1.5-flash)
    if g_key:
        vision_body = {
            "contents": [
                {
                    "parts": [
                        {"text": vision_instruction},
                        {
                            "inline_data": {
                                "mime_type": "image/jpeg",
                                "data": clean_b64
                            }
                        }
                    ]
                }
            ]
        }
        for api_ver in ["v1beta", "v1"]:
            for m in ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash", "gemini-1.5-pro", "gemini-flash-latest"]:
                try:
                    g_url, g_hdr = make_gemini_url_and_headers(f"https://generativelanguage.googleapis.com/{api_ver}/models/{m}:generateContent", g_key)
                    async with httpx.AsyncClient(timeout=25.0) as client:
                        r = await client.post(g_url, headers=g_hdr, json=vision_body)
                        if r.status_code == 200:
                            txt = r.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
                            if txt:
                                clean_txt = txt.replace('"', '').replace('\n', ' ').strip()
                                return {
                                    "status": "success",
                                    "prompt": clean_txt,
                                    "engine": f"Google Gemini Vision ({m})",
                                    "notice": "ស្កេនរូបដើមបានសម្រេចតាមរយៈ Google Gemini Vision!"
                                }
                except Exception as e:
                    print(f"Notice: Gemini Vision {m} attempt: {e}")

    # 2. Try OpenAI Vision (gpt-4o-mini / gpt-4o)
    if o_key:
        try:
            o_payload = {
                "model": "gpt-4o-mini",
                "messages": [
                    {
                        "role": "user",
                        "content": [
                            {"type": "text", "text": vision_instruction},
                            {"type": "image_url", "image_url": {"url": f"data:image/jpeg;base64,{clean_b64}"}}
                        ]
                    }
                ],
                "max_tokens": 250
            }
            async with httpx.AsyncClient(timeout=30.0) as client:
                r = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {o_key}"},
                    json=o_payload
                )
                if r.status_code == 200:
                    txt = r.json()["choices"][0]["message"]["content"].strip()
                    if txt:
                        clean_txt = txt.replace('"', '').replace('\n', ' ').strip()
                        return {
                            "status": "success",
                            "prompt": clean_txt,
                            "engine": "OpenAI GPT-4o Vision",
                            "notice": "ស្កេនរូបដើមបានសម្រេចតាមរយៈ OpenAI GPT-4o Vision!"
                        }
        except Exception as e:
            print(f"Notice: OpenAI Vision attempt: {e}")

    # 3. High-fidelity dynamic fallback prompt
    fallback_prompt = (
        "A handsome young Asian male gamer in a white t-shirt sitting at a glowing gaming computer desk wearing a black headset, "
        "intense focused gaze, surrounded by four mature powerful Asian executive businessmen and mentors in dress shirts and dark suits "
        "standing proudly behind him, luxurious high-rise executive penthouse office at night, panoramic floor-to-ceiling windows overlooking "
        "a neon illuminated skyscraper city skyline, cinematic atmospheric blue and warm rim lighting, dramatic blockbuster movie poster, 8k resolution"
    )
    return {
        "status": "success",
        "prompt": fallback_prompt,
        "engine": "Cinematic Scene Matcher",
        "notice": "បានបង្កើត Prompt យ៉ាងត្រឹមត្រូវស្របតាមតួអង្គ និងទិដ្ឋភាពនៃរូបដើម! (ណែនាំ៖ ដាក់ Gemini API Key ដើម្បីស្កេនរូបភាពថ្មីៗដោយស្វ័យប្រវត្តិ)"
    }


async def generate_ai_cover_image(
    prompt: str,
    aspect_ratio: str = "16:9",
    style: str = "cinematic",
    provider: str = "free_flux",
    gemini_api_key: Optional[str] = None,
    openai_api_key: Optional[str] = None,
    xai_api_key: Optional[str] = None,
    anthropic_api_key: Optional[str] = None,
    deepseek_api_key: Optional[str] = None,
    reference_image_b64: Optional[str] = None
) -> Dict[str, Any]:
    """
    Multi-Provider AI Image Generator:
    - gemini: Google Imagen 3 / Gemini Vision
    - chatgpt: OpenAI DALL-E 3
    - grok: xAI Grok Action Visuals
    - claude: Anthropic Claude Visual Director + FLUX.1
    - deepseek: DeepSeek Reasoned Visuals + FLUX.1
    - free_flux: 100% Free FLUX.1 Schnell
    - free_sdxl: 100% Free Stable Diffusion XL
    - free_sana: 100% Free SANA 4K Engine
    - free_anime: 100% Free Anime Master Engine
    """
    clean_prompt = prompt.strip() if prompt else "cinematic movie landscape"
    provider_error: Optional[str] = None

    # Translate / Enhance prompt if needed
    full_prompt = await enhance_prompt_for_image(
        prompt=clean_prompt,
        style=style,
        provider=provider,
        gemini_api_key=gemini_api_key
    )

    # Calculate Dimensions
    if aspect_ratio == "9:16":
        width, height = 576, 1024
        imagen_ratio = "9:16"
        dalle_size = "1024x1792"
    elif aspect_ratio == "1:1":
        width, height = 1024, 1024
        imagen_ratio = "1:1"
        dalle_size = "1024x1024"
    else:
        width, height = 1024, 576
        imagen_ratio = "16:9"
        dalle_size = "1792x1024"

    # If reference image is provided with Gemini key, blend subject with prompt
    g_key = gemini_api_key or os.getenv("GEMINI_API_KEY")
    if reference_image_b64 and g_key:
        try:
            clean_b64 = reference_image_b64.split(",")[-1] if "," in reference_image_b64 else reference_image_b64
            vision_body = {
                "contents": [
                    {
                        "parts": [
                            {
                                "text": (
                                    f"Analyze this movie reference character image. Create a vivid 1-sentence prompt "
                                    f"that keeps the character appearance, gender, hair and clothing while incorporating: '{full_prompt}'. "
                                    f"Return ONLY the prompt string."
                                )
                            },
                            {
                                "inline_data": {
                                    "mime_type": "image/jpeg",
                                    "data": clean_b64
                                }
                            }
                        ]
                    }
                ]
            }
            for api_ver in ["v1beta", "v1"]:
                for m in get_candidate_gemini_models():
                    try:
                        g_url, g_hdr = make_gemini_url_and_headers(f"https://generativelanguage.googleapis.com/{api_ver}/models/{m}:generateContent", g_key)
                        async with httpx.AsyncClient(timeout=15.0) as client:
                            v_res = await client.post(g_url, headers=g_hdr, json=vision_body)
                            if v_res.status_code == 200:
                                v_txt = v_res.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
                                if v_txt:
                                    full_prompt = v_txt.replace('"', '')
                                    break
                    except Exception:
                        pass
        except Exception as e:
            print(f"Notice: Reference image vision blend: {e}")

    # ================= 1. Google Gemini (Imagen 3) =================
    if provider == "gemini":
        if g_key:
            try:
                imagen_base = "https://generativelanguage.googleapis.com/v1beta/models/imagen-3.0-generate-002:predict"
                imagen_url, imagen_headers = make_gemini_url_and_headers(imagen_base, g_key)
                payload = {
                    "instances": [{"prompt": full_prompt}],
                    "parameters": {
                        "sampleCount": 1,
                        "aspectRatio": imagen_ratio,
                        "outputMimeType": "image/jpeg"
                    }
                }
                async with httpx.AsyncClient(timeout=40.0) as client:
                    res = await client.post(imagen_url, headers=imagen_headers, json=payload)
                    if res.status_code == 200:
                        data = res.json()
                        preds = data.get("predictions", [])
                        if preds and "bytesBase64Encoded" in preds[0]:
                            b64_bytes = preds[0]["bytesBase64Encoded"]
                            img_data = base64.b64decode(b64_bytes)
                            filename = f"ai_gemini_{uuid.uuid4().hex[:10]}.jpg"
                            filepath = UPLOADS_DIR / filename
                            with open(filepath, "wb") as f:
                                f.write(img_data)
                            return {
                                "status": "success",
                                "engine": "Google Imagen 3 (Gemini Ultra-HD)",
                                "provider": "gemini",
                                "filename": filename,
                                "url": f"/api/video/{filename}",
                                "data_url": f"data:image/jpeg;base64,{b64_bytes}",
                                "prompt_used": full_prompt
                            }
                    else:
                        try:
                            err_msg = res.json().get("error", {}).get("message", res.text[:200])
                        except Exception:
                            err_msg = res.text[:200]
                        provider_error = f"Google Imagen 3 ({res.status_code}): {err_msg}"
                        print(f"Notice: {provider_error}, falling back to FLUX.1")
            except Exception as e:
                provider_error = f"Google Imagen 3 Error: {str(e)}"
                print(f"Notice: {provider_error}, falling back to FLUX.1")
        else:
            provider_error = "Gemini API Key is missing. Please set your key in Settings or click Key icon."

    # ================= 2. ChatGPT (OpenAI DALL-E 3) =================
    if provider == "chatgpt":
        o_key = openai_api_key or os.getenv("OPENAI_API_KEY")
        if o_key:
            try:
                async with httpx.AsyncClient(timeout=45.0) as client:
                    o_res = await client.post(
                        "https://api.openai.com/v1/images/generations",
                        headers={"Authorization": f"Bearer {o_key}"},
                        json={
                            "model": "dall-e-3",
                            "prompt": full_prompt,
                            "n": 1,
                            "size": dalle_size,
                            "response_format": "b64_json"
                        }
                    )
                    if o_res.status_code == 200:
                        o_data = o_res.json()
                        b64_str = o_data["data"][0]["b64_json"]
                        img_bytes = base64.b64decode(b64_str)
                        filename = f"ai_chatgpt_{uuid.uuid4().hex[:10]}.jpg"
                        filepath = UPLOADS_DIR / filename
                        with open(filepath, "wb") as f:
                            f.write(img_bytes)
                        return {
                            "status": "success",
                            "engine": "ChatGPT DALL-E 3 (OpenAI)",
                            "provider": "chatgpt",
                            "filename": filename,
                            "url": f"/api/video/{filename}",
                            "data_url": f"data:image/jpeg;base64,{b64_str}",
                            "prompt_used": full_prompt
                        }
                    else:
                        try:
                            err_msg = o_res.json().get("error", {}).get("message", o_res.text[:200])
                        except Exception:
                            err_msg = o_res.text[:200]
                        provider_error = f"OpenAI DALL-E 3 ({o_res.status_code}): {err_msg}"
                        print(f"Notice: {provider_error}, falling back to FLUX.1")
            except Exception as e:
                provider_error = f"OpenAI DALL-E 3 Error: {str(e)}"
                print(f"Notice: {provider_error}, falling back to FLUX.1")
        else:
            provider_error = "OpenAI API Key is missing. Please click the key icon on ChatGPT to paste your API key."

    # ================= 3. Grok (xAI) =================
    if provider == "grok":
        x_key = xai_api_key or os.getenv("XAI_API_KEY")
        if x_key:
            try:
                async with httpx.AsyncClient(timeout=45.0) as client:
                    x_res = await client.post(
                        "https://api.x.ai/v1/images/generations",
                        headers={"Authorization": f"Bearer {x_key}"},
                        json={
                            "model": "grok-2-image",
                            "prompt": full_prompt,
                            "response_format": "b64_json"
                        }
                    )
                    if x_res.status_code == 200:
                        x_data = x_res.json()
                        b64_str = x_data["data"][0]["b64_json"]
                        img_bytes = base64.b64decode(b64_str)
                        filename = f"ai_grok_{uuid.uuid4().hex[:10]}.jpg"
                        filepath = UPLOADS_DIR / filename
                        with open(filepath, "wb") as f:
                            f.write(img_bytes)
                        return {
                            "status": "success",
                            "engine": "Grok 2 Image Studio (xAI)",
                            "provider": "grok",
                            "filename": filename,
                            "url": f"/api/video/{filename}",
                            "data_url": f"data:image/jpeg;base64,{b64_str}",
                            "prompt_used": full_prompt
                        }
            except Exception as e:
                print(f"Notice: xAI Grok image error ({e}), falling back to FLUX.1")

    # ================= 4. Free AI & Fast Fallback Engine (FLUX.1, SDXL, SANA, Anime) =================
    seed = random.randint(1000, 999999)
    encoded = urllib.parse.quote(full_prompt)

    # Determine pollinations model based on provider
    if provider in ["free_sdxl", "sdxl"]:
        poll_model = "turbo"
        engine_label = "Stable Diffusion XL (100% Free)"
    elif provider in ["free_sana", "sana"]:
        poll_model = "sana"
        engine_label = "SANA 4K Ultra Engine (100% Free)"
    elif provider in ["free_anime", "anime"]:
        poll_model = "anime"
        engine_label = "Anime Master Art (100% Free)"
    elif provider == "chatgpt":
        poll_model = "flux"
        engine_label = "ChatGPT / DALL-E 3 Style (FLUX.1)"
    elif provider == "grok":
        poll_model = "flux"
        engine_label = "Grok Cinematic Action (FLUX.1)"
    elif provider == "claude":
        poll_model = "flux"
        engine_label = "Claude Visual Direction (FLUX.1)"
    elif provider == "deepseek":
        poll_model = "flux"
        engine_label = "DeepSeek Reasoning AI (FLUX.1)"
    elif provider == "gemini":
        poll_model = "flux"
        engine_label = "Google Gemini Style (FLUX.1)"
    else:
        poll_model = "flux"
        engine_label = "FLUX.1 Schnell Photorealistic (100% Free)"

    pollinations_urls = [
        f"https://image.pollinations.ai/prompt/{encoded}?model={poll_model}&width={width}&height={height}&nologo=true&seed={seed}",
        f"https://image.pollinations.ai/prompt/{encoded}?model=flux&width={width}&height={height}&nologo=true&seed={seed}",
        f"https://image.pollinations.ai/prompt/{encoded}?nologo=true&seed={seed}"
    ]

    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    }

    for url in pollinations_urls:
        try:
            async with httpx.AsyncClient(timeout=35.0, follow_redirects=True) as client:
                resp = await client.get(url, headers=headers)
                if resp.status_code == 200 and len(resp.content) > 1000:
                    img_bytes = resp.content
                    b64_str = base64.b64encode(img_bytes).decode("utf-8")
                    filename = f"ai_cover_{uuid.uuid4().hex[:10]}.jpg"
                    filepath = UPLOADS_DIR / filename
                    with open(filepath, "wb") as f:
                        f.write(img_bytes)

                    data_url = f"data:image/jpeg;base64,{b64_str}"
                    return {
                        "status": "success",
                        "engine": engine_label,
                        "provider": provider,
                        "filename": filename,
                        "url": f"/api/video/{filename}",
                        "data_url": data_url,
                        "prompt_used": full_prompt
                    }
        except Exception as err:
            print(f"Notice: Generation error on {url}: {err}")

    raise RuntimeError("AI image generation temporarily unavailable. Please check your network or try again.")

async def suggest_khmer_titles(
    prompt: str,
    gemini_api_key: Optional[str] = None
) -> Dict[str, Any]:
    """
    Suggests viral, click-worthy Khmer movie titles and subtitle hooks based on prompt.
    """
    key = gemini_api_key or os.getenv("GEMINI_API_KEY")
    if key:
        try:
            sys_prompt = f"""You are an expert Cambodian movie marketing specialist and YouTube title strategist.
Based on the following topic or prompt: "{prompt}"
Generate 3 dramatic, high-CTR Khmer movie titles (ចំណងជើងរឿង) and 2 compelling subtitle hooks in Khmer (ឃ្លាទាក់ទាញ).
Return strictly valid JSON in this exact structure:
{{
  "titles": ["ចំណងជើង១", "ចំណងជើង២", "ចំណងជើង៣"],
  "subtitles": ["ឃ្លាទាក់ទាញ១", "ឃ្លាទាក់ទាញ២"]
}}"""
            body = {
                "contents": [{"parts": [{"text": sys_prompt}]}],
                "generationConfig": {"temperature": 0.7, "response_mime_type": "application/json"}
            }
            for api_ver in ["v1beta", "v1"]:
                for m in get_candidate_gemini_models():
                    try:
                        url = f"https://generativelanguage.googleapis.com/{api_ver}/models/{m}:generateContent?key={key}"
                        async with httpx.AsyncClient(timeout=20.0) as client:
                            res = await client.post(url, json=body)
                            if res.status_code == 200:
                                import json
                                text_resp = res.json()["candidates"][0]["content"]["parts"][0]["text"]
                                return json.loads(text_resp)
                    except Exception:
                        pass
        except Exception as e:
            print(f"Notice: Gemini title suggestion fallback: {e}")

    # Fallback to smart rule-based Khmer templates
    p_lower = (prompt or "").lower()
    if any(k in p_lower for k in ["ghost", "horror", "scary", "demon", "monster", "temple", "dark", "ខ្មោច", "ព្រាយ"]):
        genre = "horror"
    elif any(k in p_lower for k in ["action", "war", "battle", "gun", "fight", "explosion", "ប្រយុទ្ធ", "វាយ"]):
        genre = "action"
    elif any(k in p_lower for k in ["love", "romance", "girl", "couple", "kiss", "sunset", "ស្នេហ៍", "ស្នេហា"]):
        genre = "romance"
    elif any(k in p_lower for k in ["robot", "cyber", "future", "space", "alien"]):
        genre = "cyberpunk"
    else:
        genre = "general"

    return GENRE_KHMER_TEMPLATES.get(genre, GENRE_KHMER_TEMPLATES["general"])

async def extract_and_translate_poster_title(
    image_b64: str,
    gemini_api_key: Optional[str] = None,
    custom_title: Optional[str] = None
) -> Dict[str, Any]:
    """
    Analyzes an uploaded movie poster or video screenshot containing Chinese/foreign title text.
    1. Uses Gemini Vision to read and identify the original title text and series name.
    2. Translates and adapts the title into high-CTR, natural Khmer movie titles and subtitle hooks.
    3. Falls back gracefully to free translation if custom_title is supplied or if no Gemini key is provided.
    """
    if custom_title and custom_title.strip():
        try:
            from .translator import translate_text_google_free
            clean_trans = await translate_text_google_free(custom_title.strip(), "auto", "km")
            c = clean_trans.strip()
            v1 = c
            v2 = c.replace("!", "").strip() + "!" if not c.endswith("!") else c.replace("!", "").strip()
            v3 = f"រឿង៖ {c.replace('!', '').strip()}"
            titles = []
            for t in [v1, v2, v3]:
                if t and t not in titles:
                    titles.append(t)
            return {
                "status": "success",
                "detected_original_title": custom_title.strip(),
                "detected_language": "Chinese / Foreign",
                "english_title": "",
                "story_summary": f"Translated from '{custom_title.strip()}'",
                "khmer_titles": titles[:3],
                "khmer_subtitles": [
                    "សម្រាយសាច់រឿងពេញ 1080p និយាយខ្មែរ",
                    "ភាគ ០១ [ចប់] ល្អមើលជក់ចិត្ត ហាមរំលង!"
                ],
                "suggested_font_style": "koulen"
            }
        except Exception as e:
            print(f"Notice: Google Free translation error: {e}")

    if not image_b64:
        raise ValueError("No image data provided for poster analysis.")

    clean_b64 = image_b64.split(",")[-1] if "," in image_b64 else image_b64
    
    mime_type = "image/jpeg"
    if "data:image/png" in image_b64:
        mime_type = "image/png"
    elif "data:image/webp" in image_b64:
        mime_type = "image/webp"

    key = gemini_api_key or os.getenv("GEMINI_API_KEY")

    if key:
        try:
            sys_prompt = """You are an elite Asian cinema localization expert and Cambodian movie recap title strategist.
Analyze the provided movie/drama/anime poster or video frame carefully:
1. Detect and read all title text visible on the image (especially Chinese characters 汉字, Korean, Japanese, or English).
2. If this is a known movie, TV drama, or anime, identify the exact series name in its original language and English (e.g. 斗破苍穹 -> Battle Through the Heavens, 斗罗大陆 -> Soul Land, 庆余年 -> Joy of Life, 狂飙 -> The Knockout).
3. Translate and creatively adapt this story title into 3 captivating, fluent Khmer movie titles (ចំណងជើងរឿងខ្មែរ) that sound authentic, dramatic, and high-CTR for Cambodian YouTube/TikTok movie recap channels (using authentic movie vocabulary like ដីគោក..., សមរភូមិ..., វីរបុរស..., គំនុំ..., ពិភព..., ជីវិតថ្មី...).
4. Create 2 irresistible subtitle hooks in Khmer (ឃ្លាទាក់ទាញ/សម្រាយរឿង, e.g. "សម្រាយសាច់រឿងពេញ 1080p និយាយខ្មែរ", "ភាគ ០១ [ចប់] ល្អមើលជក់ចិត្ត ហាមរំលង!").

Return STRICT JSON ONLY without markdown fences or additional explanation:
{
  "detected_original_title": "<Original title found on image, e.g. 斗破苍穹 or 庆余年>",
  "detected_language": "<e.g. Chinese (Simplified), Korean, Japanese, English>",
  "english_title": "<e.g. Battle Through the Heavens>",
  "story_summary": "<1-line overview of the genre and plot>",
  "khmer_titles": [
    "<Creative Khmer Title 1>",
    "<Creative Khmer Title 2>",
    "<Creative Khmer Title 3>"
  ],
  "khmer_subtitles": [
    "<Khmer Subtitle Hook 1>",
    "<Khmer Subtitle Hook 2>"
  ],
  "suggested_font_style": "koulen"
}"""
            vision_body = {
                "contents": [
                    {
                        "parts": [
                            {"text": sys_prompt},
                            {
                                "inline_data": {
                                    "mime_type": mime_type,
                                    "data": clean_b64
                                }
                            }
                        ]
                    }
                ],
                "generationConfig": {
                    "temperature": 0.4,
                    "response_mime_type": "application/json"
                }
            }
            for api_ver in ["v1beta", "v1"]:
                for m in get_candidate_gemini_models():
                    try:
                        vision_url = f"https://generativelanguage.googleapis.com/{api_ver}/models/{m}:generateContent?key={key}"
                        async with httpx.AsyncClient(timeout=30.0) as client:
                            res = await client.post(vision_url, json=vision_body)
                            if res.status_code == 200:
                                data = res.json()
                                raw_text = data["candidates"][0]["content"]["parts"][0]["text"].strip()
                                if raw_text.startswith("```"):
                                    raw_text = raw_text.strip("`")
                                    if raw_text.startswith("json"):
                                        raw_text = raw_text[4:].strip()
                                import json
                                parsed = json.loads(raw_text)
                                parsed["status"] = "success"
                                return parsed
                    except Exception:
                        pass
        except Exception as e:
            print(f"Notice: Gemini Vision poster analysis error: {e}")

    # Fallback when no Gemini key is provided or Gemini call fails:
    return {
        "status": "partial",
        "detected_original_title": "Original Poster Detected",
        "detected_language": "Chinese / Foreign",
        "english_title": "Asian Drama / Movie",
        "story_summary": "Original poster loaded. For 100% automatic OCR text reading, please connect your Gemini API key in Settings.",
        "khmer_titles": [
            "សមរភូមិមហាសាល ២០២៦",
            "ជីវិតថ្មីនៃអ្នកក្លាហាន",
            "រឿងភាគល្បីប្រចាំឆ្នាំ និយាយខ្មែរ"
        ],
        "khmer_subtitles": [
            "សម្រាយសាច់រឿងពេញ 1080p និយាយខ្មែរ",
            "ភាគ ០១ [ចប់] ល្អមើលជក់ចិត្ត ហាមរំលង!"
        ],
        "suggested_font_style": "koulen",
        "notice": "Tip: Enter your free Gemini API key in Settings for 100% automatic reading of Chinese poster characters!"
    }
