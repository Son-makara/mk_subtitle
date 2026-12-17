# MK Movie - Subtitle & Dubbing Studio

> **Khmer AI Subtitle, Dubbing & Video Hard-Sub Studio**  
> An all-in-one desktop and web application for automated video transcription (OpenAI Whisper & faster-whisper), offline hardsub OCR extraction (RapidOCR), AI translation to Khmer (Google Translate, Gemini Flash, & optional offline NLLB-200), pitch-matched Edge-TTS multi-character voice dubbing, UVR AI vocal separation, interactive timeline range STT selection, CapCut-style studio effects (interactive delogo/blur box, anti-copyright mirror & zoom, episode badges, dynamic watermarks), media utilities (merge, split, speed, quick mirror), and hardware-accelerated (AMD AMF GPU / CPU) multi-episode batch video rendering.

---

## 🇰🇭 សេចក្តីណែនាំជាភាសាខ្មែរ (Step-by-Step Guide សម្រាប់ដំឡើងលើ Device ថ្មី)

> [!TIP]
> **ងាយស្រួលបំផុត!** អ្នកមិនបាច់ស្វែងរក និង Install Python, Node.js ឬ FFmpeg ដោយដៃទេ។ គ្រាន់តែធ្វើតាមជំហានខាងក្រោម កម្មវិធីនឹងដំណើរការបាន 100% លើម៉ាស៊ីនថ្មី។

### ✅ ជំហានត្រៀមមុនដំឡើង (ត្រូវការលើ PC ថ្មី)
1. **ប្រព័ន្ធប្រតិបត្តិការ**: Windows 10 ឬ Windows 11 (64-bit) និងទំហំទំនេរ **5–10 GB**។
2. **អ៊ីនធឺណិត (Internet)**: ត្រូវការអ៊ីនធឺណិតពេលដំឡើងដំបូង (ដើម្បីទាញយក Library, FFmpeg, Whisper) និងពេលប្រើ Edge-TTS / Google Translate / Gemini។
3. **ដំឡើង Khmer Fonts (សំខាន់!)**: សូម Install ពុម្ពអក្សរខ្មែរលើ Windows ថ្មីជាមុន (ដូចជា `Kantumruy Pro`, `Khmer OS Siemreap`, `Khmer OS Battambang`, `Khmer OS Muol`) — *Right-click លើ file font > Install for all users* — ដើម្បីកុំអោយអក្សរខ្មែរចេញប្រអប់ `□□□` ពេល Burn Subtitle ចូលវីដេអូ។

---

### 🔹 វិធីទី ១៖ ដំឡើងពី GitHub / ZIP លើម៉ាស៊ីនថ្មី (ណែនាំសម្រាប់ប្រើទូទៅ)
1. **ទាញយក Project**:
   - បើប្រើ Git៖ បើក PowerShell រួចវាយ:
     ```powershell
     git clone https://github.com/Son-makara/mk_subtitle.git
     cd mk_subtitle
     ```
   - ឬ Download ជា **ZIP** ពី GitHub រួច Right-click > **Extract All**។
2. **ចុចបើក `setup.bat` (Double-click)**:
   - ចាំអោយវាដំណើរការពីជំហាន `[1/8]` ដល់ `[8/8]` រហូតចេញពាក្យ **`SETUP COMPLETED!`**។
   - `setup.bat` នឹងពិនិត្យ និង Install អោយស្វ័យប្រវត្តិទាំងអស់៖ Python 3.11, Node.js, FFmpeg (`tools\ffmpeg.exe`), WebView2, `venv`, PyTorch (មាន CUDA ស្វ័យប្រវត្តិបើម៉ាស៊ីនមាន NVIDIA GPU), `frontend/dist`, និង Whisper AI Model។
   - *(ប្រសិនបើ Windows លោតផ្ទាំង "Windows protected your PC" សូមចុច **More info** > **Run anyway**)*។
3. **ចុចបើក `run.bat` (Double-click)**:
   - កម្មវិធី MK Subtitle Studio នឹងបើកឡើងភ្លាមៗ!
4. **ភ្ជាប់ Gemini API Key (ស្រេចចិត្ត - មាន Google Translate ប្រើ Free ស្រាប់)**:
   - ចុច **Settings (⚙️)** ខាងលើកម្មវិធី > បញ្ចូល **Gemini API Key** (យក Free ពី [aistudio.google.com](https://aistudio.google.com/app/apikey)) ឬ Copy file `storage\settings.json` ពីម៉ាស៊ីនចាស់មកដាក់។

---

### 🔹 វិធីទី ២៖ ប្រើ Folder ចល័ត Portable `.exe` (មិនបាច់ Install Python/Node.js លើ PC ថ្មី)
1. នៅលើម៉ាស៊ីនដើមរបស់អ្នក បើក PowerShell ក្នុង folder project រួចវាយ៖
   ```powershell
   .\run.bat build
   ```
2. Copy folder **`dist\MK-Subtitle-Studio\`** ទាំងមូលដាក់ USB ឬផ្ញើទៅ PC ថ្មី។
3. ពិនិត្យលើ PC ថ្មីអោយប្រាកដថា៖
   - មាន folder `tools\ffmpeg.exe` និង `tools\ffprobe.exe` នៅខាងក្នុង `dist\MK-Subtitle-Studio\tools\`។
   - PC ថ្មីមាន **Khmer Fonts** និង **Microsoft Edge WebView2** (Windows 11 មានស្រាប់; បើ Windows 10 ខ្វះ សូម Install ពី [Microsoft WebView2](https://developer.microsoft.com/en-us/microsoft-edge/webview2/))។
4. Double-click លើ **`MK-Subtitle-Studio.exe`** ដើម្បីប្រើប្រាស់ភ្លាមៗ! *(ពេលបើកលើកដំបូងនៅលើ PC ថ្មី វានឹងបង្កើត Shortcut `MK Subtitle Studio` លើ Desktop ដោយស្វ័យប្រវត្តិ)*។

> [!NOTE]
> **បើបើកកម្មវិធីហើយគាំង ឬចេញអេក្រង់ស (Blank Screen)៖**  
> 1. ពិនិត្យមើល file `storage\startup_error.log` (ឬ `dist\MK-Subtitle-Studio\storage\startup_error.log`) ដើម្បីដឹងមូលហេតុពិតប្រាកដ។  
> 2. បើទើបកែ Code ថ្មីៗ ហើយបើក `run.bat` មិនដំណើរការ សូមរត់ `.\run.bat build` ម្តងទៀត ឬលុប folder `dist\` ចោលអោយវារត់តាម Python វិញ។

---

## 💻 System Requirements (For Any Device)

| Requirement | Recommended | Notes |
| :--- | :--- | :--- |
| **Operating System** | **Windows 10 / 11 (64-bit)** or **Linux** | Windows uses 1-click `setup.bat` & `run.bat`. Linux uses `setup.sh` & `run.sh`. macOS is supported via [Manual Cross-Platform Setup](#-advanced-manual-step-by-step-installation). |
| **Python** | **3.10 – 3.14** (3.11 recommended) | Installed automatically by `setup.bat` on Windows if missing. |
| **Node.js** | **LTS (18+ / 20+ / 22+)** | Installed automatically by `setup.bat` on Windows if missing. |
| **Disk Space** | **5–10 GB free** | Needed for Python `venv`, PyTorch/CUDA, Whisper models, Node packages, and video exports. |
| **GPU (Optional)** | NVIDIA (CUDA 12.4) or AMD (AMF) | NVIDIA CUDA accelerates Whisper STT through PyTorch; AMD AMF (`h264_amf`) accelerates video encoding. CPU fallback works everywhere. |
| **Khmer Fonts** | `Kantumruy Pro`, `Khmer OS Siemreap`, `Khmer OS Battambang`, `Noto Sans Khmer` | **Important on a new PC:** Install Khmer fonts on the OS so burned-in Khmer subtitles render cleanly instead of boxes (`□□□`). |
| **Internet** | Required during setup & cloud tools | Needed for initial downloads, Edge-TTS dubbing, Google Translate, and Gemini API. |

---

## ⚡ 1-Click All-in-One Setup (For Any New Windows PC)

> [!TIP]
> **No manual software installation required on Windows!**  
> You do **not** need to manually search for or install Python, Node.js, FFmpeg, or CUDA first. Simply run **`setup.bat`** on your new PC and it will automatically check, download, install, and configure everything needed.

### How to Install:

1. **Download or Clone the Project**:
   ```powershell
   git clone https://github.com/Son-makara/mk_subtitle.git
   cd mk_subtitle
   ```
   *(Or download the ZIP from GitHub, right-click > **Extract All**, and open the folder)*.

2. **Double-click `setup.bat`**:
   - Simply double-click **`setup.bat`** in File Explorer (or run `.\setup.bat` in PowerShell).

3. **What `setup.bat` does automatically**:
   - 🔍 **Python**: Detects existing Python (3.10–3.14) or installs Python 3.11 with PATH configuration automatically.
   - 📦 **Node.js & npm**: Checks for Node.js LTS; installs it automatically if missing.
   - 🎥 **FFmpeg & FFprobe**: Automatically downloads and extracts official FFmpeg essentials directly into `tools\ffmpeg.exe` and `tools\ffprobe.exe` (or copies from system PATH if already installed).
   - 🪟 **Microsoft Edge WebView2**: Verifies the desktop runtime is installed; installs silently if missing.
   - 🐍 **Virtual Environment (`venv`)**: Creates an isolated Python environment and installs all requirements from [`requirements.txt`](requirements.txt).
   - ⚡ **GPU Auto-Detection (CUDA)**: Automatically checks for an NVIDIA graphics card and installs CUDA 12.4 PyTorch acceleration (or keeps standard CPU/AMD AMF support).
   - 🎨 **Frontend UI**: Automatically installs packages (`npm install`) and builds the production React 19 / Vite interface (`frontend/dist`).
   - 🤖 **AI Models**: Verifies the bundled UVR vocal separation model (`models/UVR-MDX-NET-Voc_FT.fp16acc.tflite`) and pre-caches the `faster-whisper` `base` speech model.
   - 🚀 **1-Click Launch & Desktop Shortcut**: Runs a backend import diagnostic, automatically creates a **`MK Subtitle Studio`** shortcut on your Windows Desktop, and offers to launch immediately!

4. **Optional Extra Packages (Only If Needed)**:
   `setup.bat` already installs all core studio dependencies from [`requirements.txt`](requirements.txt) (including `faster-whisper`, `rapidocr-onnxruntime` + OpenCV, `edge-tts`, `ai-edge-litert`, and `librosa` for UVR AI vocal separation), and also installs **PyInstaller** separately for building `.exe` packages. You only need these optional extras if you use offline HuggingFace models or an older setup is missing PyInstaller:
   ```powershell
   .\venv\Scripts\Activate.ps1

   # Optional: 100% offline Meta NLLB-200 translation & Meta MMS-TTS Khmer voice
   pip install transformers

   # Optional: Only if `build_desktop_exe.bat` reports PyInstaller is missing
   pip install pyinstaller
   ```

---

## 🐧 Linux Setup & Launch (`setup.sh` & `run.sh`)

You can install and run **MK Subtitle & Dubbing Studio** on Linux (Ubuntu/Debian, Fedora, Arch, openSUSE) using the automated Linux scripts:

```bash
git clone https://github.com/Son-makara/mk_subtitle.git
cd mk_subtitle
chmod +x setup.sh run.sh
./setup.sh
./run.sh
```

- **`./setup.sh`** checks for Python 3.10+, `python3-venv`, Node.js & npm, FFmpeg/FFprobe, and Khmer fonts (`fc-list :lang=km`), prompts to install any missing system packages via your distro's package manager (`apt`/`dnf`/`pacman`/`zypper`, or pass `-y` to auto-confirm), creates `./venv`, installs `requirements.txt`, and builds `frontend/dist`.
- **`./run.sh`** starts the FastAPI backend on `http://127.0.0.1:8800` (or the next available port) and opens your default browser automatically.
  - `./run.sh --desktop` — Launch native `pywebview` window (requires GTK / WebKit2GTK on Linux).
  - `./run.sh --dev` — Start backend with `--reload` for development.
  - `./run.sh --no-browser` — Start the server without opening a browser tab.

> [!NOTE]
> On Linux, Windows-only "Open in Explorer" folder buttons return `unsupported`; your exported files are saved directly in `storage/exports/`.

---

## 🏆 Recommended: Best Ways to Use on Another Device (Zero Errors)

Choose the option that fits the target computer:

### Option A — Portable Folder (Fastest, No Python/Node Needed on Target PC)
Best if you want to move the app to another **Windows 10/11** PC quickly without installing Python, Node.js, or downloading packages again:
1. On your main PC, run:
   ```powershell
   .\run.bat build
   ```
2. Copy the entire **`dist\MK-Subtitle-Studio\`** folder to the new PC (USB drive / cloud / network).
3. On the new PC, verify:
   - `dist\MK-Subtitle-Studio\tools\ffmpeg.exe` and `ffprobe.exe` are inside the `tools\` subfolder.
   - **Khmer fonts** (e.g. `Kantumruy Pro`, `Khmer OS Siemreap`) are installed on Windows.
   - **Microsoft Edge WebView2 Runtime** is installed (built into Windows 11; if missing on Windows 10, install from [Microsoft WebView2](https://developer.microsoft.com/en-us/microsoft-edge/webview2/)).
4. Double-click **`MK-Subtitle-Studio.exe`** inside that folder *(on first launch on a new PC, it automatically creates a **`MK Subtitle Studio`** shortcut on your Desktop)*.

### Option B — Full GitHub Setup on a New PC (Recommended for Updates & GPU Tuning)
Best if the new PC has its own NVIDIA/AMD GPU or you want `git pull` updates:
1. Install **Khmer Fonts** on the new PC (`Kantumruy Pro`, `Khmer OS Siemreap`, `Khmer OS Battambang`).
2. Clone or extract the repo:
   ```powershell
   git clone https://github.com/Son-makara/mk_subtitle.git
   cd mk_subtitle
   ```
3. Double-click **`setup.bat`** (wait for steps `1/8` through `8/8` to print `SETUP COMPLETED!`).
   - *Tip:* If Python is not installed yet, `setup.bat` ignores the Windows Store `WindowsApps` stub and installs real Python 3.11 + `venv` + FFmpeg + CUDA PyTorch (if NVIDIA GPU is detected) + `frontend/dist` automatically.
4. Double-click **`run.bat`** to launch.
5. Open **Settings (⚙️)** and enter your Gemini API key (or copy `storage/settings.json` from your old PC).

---

## 🔄 Moving to Another Device (Portability Checklist)

Because heavy binaries, local caches, and personal API keys are excluded by [`.gitignore`](.gitignore), keep these points in mind when setting up on a second PC:

- **What is NOT synced by Git**:
  - `venv/`, `node_modules/`, `frontend/dist/`, and `tools/ffmpeg.exe` / `tools/ffprobe.exe` *(re-created automatically by `setup.bat`)*.
  - `storage/settings.json` *(your saved Gemini API key, OAuth config, and studio tool presets)*.
  - `storage/uploads/`, `storage/audio_cache/`, `storage/exports/`, and `storage/webview_profile/`.
  - Downloaded AI weights (`%USERPROFILE%\.cache\huggingface`, `%USERPROFILE%\.cache\whisper`, and any `models/*.pt`).
- **Migrating Your Settings & API Keys**:
  - Either re-enter your Gemini API key in **Settings (⚙️)** on the new PC, or copy `storage/settings.json` from your old device into `storage/settings.json` on the new device.
- **Installing Khmer Fonts on a Fresh PC**:
  - Windows does not include all Khmer studio fonts by default (`Kantumruy Pro`, `Khmer OS Siemreap`, `Khmer OS Battambang`, `Khmer OS Muol`). Download and install your preferred Khmer `.ttf` fonts (**Right-click > Install for all users**) so FFmpeg hard-sub rendering displays Khmer script properly.
- **Portable Standalone `.exe` Option (No Python/Node Required on Target PC)**:
  - On your build PC, run `.\run.bat build` (or `python desktop_app.py --build`) to generate `dist\MK-Subtitle-Studio\MK-Subtitle-Studio.exe`.
  - Before copying `dist\MK-Subtitle-Studio\` to another Windows PC, verify that `dist\MK-Subtitle-Studio\tools\ffmpeg.exe` and `ffprobe.exe` exist (if missing, copy them from `tools\`).

---

## 🛠️ How All Studio Tools Function Out of the Box

Once `setup.bat` (or manual setup) finishes, every feature in the studio is ready:

| Feature / Tool | Status After Setup | Hardware Acceleration / Notes |
| :--- | :--- | :--- |
| **🎙️ Speech-to-Text (STT)** | **Ready** — OpenAI Whisper & faster-whisper with Silero VAD | NVIDIA CUDA (4x speedup) or CPU INT8 |
| **🔍 Video OCR Hardsub Extractor** | **Ready** — Extract on-screen subtitles directly from video frames (RapidOCR) | 100% Offline ONNX Engine + Live ROI Preview |
| **🎯 Timeline Range STT** | **Ready** — Select missed speech with `Shift + Drag` | Instant Segment Extraction & Transcription |
| **🌐 Translation to Khmer** | **Ready** — 100% Free Google Translate + Gemini Flash API (+ optional offline NLLB-200) | Cloud API (Instant) / Offline (`transformers`) |
| **🗣️ Multi-Character Dubbing**| **Ready** — Edge-TTS Neural voices (`Piseth`, `Sreymom`, Elder, Child, Villain) | Auto Lip-Sync & Pitch-Preserved Speed Fit |
| **🎵 UVR Vocal Separation** | **Ready** — MDX-Net AI Vocal & Background Music isolation (`librosa` MDX-Net; FFmpeg fallback built in) | AI-Edge LiteRT / TFLite engine |
| **🎛️ CapCut Studio Tools** | **Ready** — Interactive Delogo Blur, Anti-Copyright, Ep Badges, Watermark | Real-time Video Canvas & GPU Burning |
| **🎬 Video Hardsub Burning** | **Ready** — High-speed video rendering with custom watermark & styles | AMD AMF (`h264_amf`) / CPU (`libx264`) |
| **🎞️ Merge, Split & Speed** | **Ready** — Multi-episode merge, duration-based split, speed change, and quick mirror | Normalized concat + stream-copy fast path / re-encode fallback |
| **🖥️ Desktop Application** | **Ready** — Lightweight native window with splash screen | Microsoft Edge WebView2 (Windows) / PyWebView |

---

## 🎬 How to Run the Studio

### Option 1: Native Desktop Application (Recommended)

Simply double-click:
```text
run.bat
```
*(The launcher automatically detects a compiled `.exe` or your `venv` virtual environment and opens the native desktop window)*.

Or run directly from an activated terminal:
```powershell
python desktop_app.py
```

To build a portable standalone `.exe` package:
```powershell
.\run.bat build
```

---

### Option 2: Web Browser & Development Mode (Windows / macOS / Linux)

If you prefer using your browser (Chrome, Edge, Brave) or want live hot-reloading:

1. **Start the FastAPI Backend**:
   ```powershell
   # Windows PowerShell
   .\venv\Scripts\Activate.ps1
   uvicorn backend.app.main:app --host 127.0.0.1 --port 8800 --reload
   ```
   ```bash
   # macOS / Linux
   source venv/bin/activate
   uvicorn backend.app.main:app --host 127.0.0.1 --port 8800 --reload
   ```

2. **Start the Frontend Vite Dev Server** *(in a second terminal)*:
   ```bash
   cd frontend
   npm run dev
   ```

3. Open your browser and navigate to:  
   👉 **`http://localhost:5173`** *(dev server proxies `/api` to `http://127.0.0.1:8800`)*  
   Or **`http://127.0.0.1:8800`** to serve the compiled `frontend/dist` production bundle directly from FastAPI.

---

### Option 3: Rebuild After Pulling Updates (Windows, Source Copy)

If you run from a Git clone and pull new code:

1. Rebuild the frontend and portable executable:
   ```powershell
   .\run.bat build
   ```
2. Or open **Settings (⚙️) → Update App**. The button runs `build_desktop_exe.bat`, streams the build log, and rebuilds `frontend/dist` plus `dist\MK-Subtitle-Studio\MK-Subtitle-Studio.exe`.
   - This requires the project source folder (it is not available inside a copied portable build).
3. Restart the app after the build completes.

---

## ⚙️ Google Gemini AI Integration & Settings

The studio comes with **100% free built-in Google Translate** (no API key required).

If you want enhanced context-aware movie subtitle translations and Dub-Fit polishing using Google Gemini:
1. Click **Settings (⚙️)** in the studio top bar.
2. Enter your **Google Gemini API Key** (Get free from [aistudio.google.com](https://aistudio.google.com/app/apikey)).
3. The studio automatically verifies the key against Google's API and enables smart fallback across discovered Gemini models (such as `gemini-3-flash-preview`, `gemini-3.1-flash-lite-preview`, `gemini-2.0-flash`, `gemini-1.5-flash`).
4. Your API key and persistent studio settings are saved locally in **`storage/settings.json`** (and browser `localStorage`) — never committed to Git.

You can also pass keys or server overrides via environment variables when launching `uvicorn` manually:
```powershell
# PowerShell example (optional overrides read by backend/app/config.py & main.py)
$env:GEMINI_API_KEY="your_gemini_api_key_here"
$env:MK_HOST="127.0.0.1"
$env:MK_PORT="8800"
$env:MK_DEBUG="True"
```
*(Note: `desktop_app.py` / `run.bat` automatically binds `127.0.0.1` on port `8800` or the next free port if `8800` is busy.)*

---

## 🚀 Key Features & Studio Toolsets

### 1. 🎯 Timeline Range Selection & Targeted STT
- **Shift + Mouse Drag**: Hold `Shift` and drag across any section of the timeline where speech was missed or skipped to select a precise timeframe `[startTime, endTime]`.
- **`🎯 Range STT` Tool**: Toggle range selection mode with one click to select ranges using only the mouse.
- **Floating Range Action Bar**:
  - `🎙️ Transcribe STT`: Automatically cuts the audio segment, runs Whisper, translates to Khmer, and inserts new subtitle lines into the timeline.
  - `🔍 OCR Hardsub`: Opens the hardsub OCR extractor for the selected range and adds detected on-screen text to the timeline.
  - `➕ Add Line`: Creates an empty subtitle block spanning the selected duration.
  - `Play`: Moves the playhead to the start of the selected range for preview.
  - **Draggable Boundary Handles**: Drag the left or right edges to fine-tune start/end timestamps down to milliseconds.
  - `🎙️ STT Line`: One-click re-transcribe for individual selected subtitle blocks.

### 2. 🔍 Video OCR: Hardsub Text Extractor (100% Offline RapidOCR)
- **Direct Video Pixel Subtitle Extraction**: Extract hardcoded Chinese, English, Thai, or foreign subtitles burned into video frames without relying on audio speech.
- **Interactive Subtitle ROI Bounding Box**: Fine-tune the subtitle detection area with presets (`Bottom Subtitle`, `Tight Bottom`, `Lower Half`, `Top Header`) or custom sliders (Top Y, Left X, Width, Height).
- **Instant Frame Test Preview**: Click `Test ROI` to see the exact cropped frame and detected text at the current cursor timestamp before running a full scan.
- **Auto-Clustering & Temporal Merging**: Intelligent string similarity matching merges consecutive matching frames into clean subtitle intervals.
- **Integrated Khmer Auto-Translate**: Automatically translates extracted text to Khmer via Google Translate or Gemini Flash and adds them directly to the Timeline.

### 3. 🎛️ CapCut-Style Unified Studio Tools Panel
Integrated directly beneath the video player with persistent auto-saving (`/api/settings/studio` -> `storage/settings.json`):
- **🔲 Blur Box (Interactive Delogo)**: Drag-and-drop on-screen blur box to conceal foreign TV station watermarks. Supports Rectangle, Rounded Box, and Oval shapes with adjustable blur strength and borders.
- **🏷️ Watermark Branding**: Add custom logo images or styled channel text with opacity, positioning, and **Auto-Move Mode** (shifts positions every X seconds to bypass platform copyright fingerprinting).
- **🪞 Mirror & Shield Protection**: Horizontal flip, vertical flip, degree rotation, subtle zoom (e.g. 1.03x), and video speed adjustment to avoid copyright strikes.
- **🔊 Audio & BGM Ducking**: Dynamic audio ducking that automatically softens background music when dubbed Khmer speech plays, plus custom MP3/WAV background music track support.
- **🎚️ Multi-Track Audio Mixer (DAW)**: Dedicated professional channel fader modal controlling Track A0 (Original Video Audio), Track B1 (Clean BGM / Music), Track A1 (Khmer Dubbed Voice), and Master Bus Output with Mute/Solo, dB indicators, animated VU meters, and presets.
- **🎨 Subtitle Style Presets**: 1-click styles (⭐ Yellow, ⬛ Box Dark, ⚪ White, ⚡ Anime, 🏆 Gold, 🩸 Red), font size slider, and vertical position offset.
- **🎬 Episode Badges**: Automatic episode overlay badges (e.g. `ភាគទី 01` / `EP 01`) with styled modern pills, cinema badges, and position anchors.
- **⚡ Tools & GPU Engine**: Switch instantly between **⚡ AMD AMF Hardware GPU Acceleration (`h264_amf`)** and **🖥️ CPU Software Encoding (`libx264`)**.

### 4. 👥 Series Cast Manager & Multi-Character Dubbing
- **🎭 Character Personas**: Assign roles to characters across episodes:
  - 👨 `Piseth` (Male Lead / Narrator)
  - 👩 `Sreymom` (Female Lead)
  - 👴 `Elder Male` (លោកតា / Wise Elder)
  - 👵 `Elder Female` (យាយចាស់ / Matriarch)
  - 🧒 `Child` (ក្មេងប្រុស / Youth)
  - 🦹 `Deep Villain` (តួអង្គកាច / Antagonist)
- **Cast Manager Modal**: Store character profiles in local storage for recurring multi-episode series.

### 5. ⚡ Audio Timing, Lip-Sync & Dub-Fit Engine
- **⚡ AI Dub-Fit Polish**: Re-phrases and condenses Khmer translations to match the exact duration of the original on-screen dialogue without sentence clipping.
- **🎯 Strict Lip-Sync**: Snaps all dubbed audio start times to align with character mouth movements on screen.
- **⚡ Auto Speed-Stretch Fit**: Calculates exact tempo multipliers to fit speech inside tight dialogue slots with zero pitch distortion.
- **⚠️ Overlaps & Ripple Align**: Detects speech collisions and auto-ripples downstream lines to prevent overlapping speech.
- **Auto-Merge Same Speaker Dialogue**: Automatically combines consecutive short lines spoken by the same character.

### 6. ⌨️ Pro-Studio Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| **`Space`** | Play / Pause Video & Timeline |
| **`F`** | Toggle Fullscreen Cinema Mode |
| **`M`** | Toggle Mute / Unmute |
| **`,` / `.`** | Step One Frame Backward / Forward |
| **`←` / `→`** | Step 0.1s backward / forward (`Shift` for 1.0s) |
| **`Home` / `End`** | Jump to Start / End of Video |
| **`[` / `]`** | Adjust Playback Speed; with subtitle(s) selected, snap Start / End to playhead |
| **`Ctrl + Mouse Wheel`** | Smooth Timeline Zoom (100% to 800%) |
| **`Shift + Mouse Drag`** | Select Timeline Range for Whisper STT / Hardsub OCR |
| **`Ctrl + R`** *(or `Ctrl + E`)* | 1-Click Render Current Video (AMF GPU / CPU) |
| **`Ctrl + Shift + R`** | Batch Render All Queued Videos |
| **`Ctrl + G`** | Generate Khmer AI Voice for Selected Lines |
| **`Ctrl + T`** | Translate Subtitles to Khmer |
| **`Ctrl + M`** | Merge Selected Subtitle Lines |
| **`Ctrl + Enter`** | Add New Subtitle Line at Current Playhead |
| **`Ctrl + Space`** | Preview Audio of Selected Subtitle Line |
| **`P`** | Preview / Generate Voice for Selected Line |
| **`L`** | Loop-Play Selected Subtitle Line |
| **`Delete`** | Delete Selected Subtitle Line(s) |
| **`Alt + ↑ / ↓`** (or `PageUp` / `PageDown`) | Previous / Next Video in Queue |
| **`Ctrl + ,`** | Open Settings |
| **`?`** / **`F1`** | Open Keyboard Shortcuts Cheat Sheet |

### 7. ✂️ Export & Media Utilities

Open the Export dialog from the studio toolbar (`Export` / scissors button) to access all media utilities in one place:

- **🎬 Burn & Render**: Burn Khmer subtitles, dubbing, watermarks, blur boxes, badges, audio mixer settings, and anti-copyright transforms into a final MP4.
- **🔗 Merge Files**: Reorder queued or local files and combine them into one movie. Each segment is normalized (audio padded/trimmed to video length) before concatenation; compatible H.264 streams use a fast stream-copy path, with automatic re-encode fallback for mixed resolutions/frame rates.
- **✂️ Split Video**: Auto-calculate segments by target minutes (e.g. 30-minute parts), edit boundaries, and export multiple files in one run.
- **⚡ Speed**: Speed up or slow down video from `0.25x` to `4x` while keeping audio in sync and optionally preserving pitch.
- **🪞 Quick Mirror**: Render horizontal/vertical flips and `0°` / `90°` / `180°` / `270°` rotation without burning subtitles.
- **📄 Export Subs**: Export the timeline as an SRT subtitle file with optional translated Khmer text.

---

## 🔧 Advanced: Manual Step-by-Step Installation

If you prefer installing tools manually without `setup.bat`, or are setting up on **macOS / Linux**:

<details>
<summary><b>Click to expand manual setup instructions (Windows, macOS & Linux)</b></summary>

### 1. Prerequisites:
- **Python**: [python.org/downloads](https://www.python.org/downloads/) (3.10–3.14; on Windows, check `[X] Add python.exe to PATH`).
- **Node.js**: [nodejs.org](https://nodejs.org/) (LTS version).
- **FFmpeg & FFprobe**:
  - **Windows**: [gyan.dev/ffmpeg/builds](https://www.gyan.dev/ffmpeg/builds/) — extract `ffmpeg.exe` and `ffprobe.exe` into `tools/` (or install via `winget install Gyan.FFmpeg`).
  - **macOS**: `brew install ffmpeg python@3.11 node`
  - **Ubuntu / Debian**: `sudo apt update && sudo apt install -y ffmpeg python3 python3-venv python3-pip nodejs npm`
- **Git**: [git-scm.com](https://git-scm.com/).

Or install prerequisites at once on Windows via `winget`:
```powershell
winget install -e --id Python.Python.3.11 --override "/passive InstallAllUsers=1 PrependPath=1"
winget install -e --id OpenJS.NodeJS.LTS
winget install -e --id Gyan.FFmpeg
winget install -e --id Microsoft.EdgeWebView2Runtime
```

### 2. Setup Commands (Windows PowerShell):
```powershell
# 1. Create and activate virtual environment
python -m venv venv
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\venv\Scripts\Activate.ps1

# 2. Install backend dependencies (includes librosa for UVR AI vocal removal)
python -m pip install --upgrade pip
pip install -r requirements.txt

# (Optional: If NVIDIA GPU, install CUDA 12.4 PyTorch):
# pip install torch torchvision torchaudio --index-url https://download.pytorch.org/whl/cu124

# 3. Build frontend bundle
cd frontend
npm install
npm run build
cd ..

# 4. Launch Studio
.\run.bat
```

### 3. Setup Commands (macOS / Linux):
> **Linux users:** You can simply run `chmod +x setup.sh run.sh && ./setup.sh && ./run.sh` instead of the manual steps below.

```bash
# 1. Create and activate virtual environment
python3 -m venv venv
source venv/bin/activate

# 2. Install backend dependencies (includes librosa for UVR AI vocal removal)
python -m pip install --upgrade pip
pip install -r requirements.txt

# 3. Build frontend bundle
cd frontend
npm install
npm run build
cd ..

# 4. Launch Studio (Browser mode or PyWebView desktop window)
uvicorn backend.app.main:app --host 127.0.0.1 --port 8800
# Or: python desktop_app.py
```

### 4. Verify Installation on the New Device:
```powershell
# Check FFmpeg & API status
.\tools\ffmpeg.exe -version
# Or run the built-in smoke test (with venv activated):
python test_suite.py
```
</details>

---

## 🛠️ Troubleshooting & Frequently Asked Questions

### 1. PowerShell Script Execution Disabled Error
- **Symptom**: `File cannot be loaded because running scripts is disabled on this system.`
- **Solution**: Double-clicking `setup.bat` automatically runs with `-ExecutionPolicy Bypass`. If running manually in PowerShell, run:
  ```powershell
  Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
  .\setup.bat
  ```

---

### 2. Windows SmartScreen or Antivirus Prompt
- **Symptom**: Windows displays *"Windows protected your PC"* when launching `setup.bat` or `MK-Subtitle-Studio.exe`.
- **Solution**: Click **More info** > **Run anyway**. This appears because scripts/executables downloaded from the internet are not code-signed.

---

### 3. Blank or White Screen in Desktop Window
- **Solution**:
  1. Ensure the frontend has been compiled:
     ```powershell
     cd frontend
     npm run build
     cd ..
     ```
  2. Verify **Microsoft Edge WebView2 Runtime** is installed on Windows. `setup.bat` installs it automatically, or download from [Microsoft Edge WebView2](https://developer.microsoft.com/en-us/microsoft-edge/webview2/).

---

### 4. Khmer Subtitles Render as Boxes (`□□□`) on a New PC
- **Cause**: The new device does not have the selected Khmer font installed at the OS level, so FFmpeg's `libass` subtitle renderer cannot find the glyph shapes.
- **Solution**: Install Khmer Unicode fonts (such as `Kantumruy Pro`, `Khmer OS Siemreap`, `Khmer OS Battambang`, or `Noto Sans Khmer`) on the PC, then restart MK Subtitle Studio so `/api/system/fonts` refreshes the font list.

---

### 5. UVR Vocal Separation Uses FFmpeg Fallback Instead of AI Model
- **Cause**: `librosa` is missing from `venv`, or `models/UVR-MDX-NET-Voc_FT.fp16acc.tflite` is missing.
- **Solution**: Re-run `setup.bat` (or activate `venv` and run `pip install -r requirements.txt`).

---

### 6. App Window Opens Blank / Stuck on "Starting studio engine..."
- **Solution**:
  1. Check `storage/startup_error.log` (or `dist\MK-Subtitle-Studio\storage\startup_error.log` in portable mode) for any exact Python error.
  2. If using `run.bat` after editing code, delete outdated `dist\` or run `.\run.bat build` to refresh the compiled `.exe`.
  3. Re-run `setup.bat` to verify all dependencies and `frontend/dist` built cleanly.

---

### 7. FFmpeg Not Found When Running on Another Device
- **Cause**: `tools/ffmpeg.exe` and `tools/ffprobe.exe` are not tracked in Git.
- **Solution**: Run `setup.bat` (which downloads them automatically into `tools/`), or install FFmpeg on your system PATH (`winget install Gyan.FFmpeg` / `brew install ffmpeg` / `apt install ffmpeg`).

---

### 8. GPU Acceleration (CUDA) Check
- Check whether PyTorch recognizes your NVIDIA GPU:
  ```powershell
  .\venv\Scripts\python.exe -c "import torch; print('CUDA available:', torch.cuda.is_available(), 'Device:', torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'CPU')"
  ```
  If `CUDA available: False` on an NVIDIA GPU, reinstall CUDA PyTorch:
  ```powershell
  .\venv\Scripts\pip.exe install --force-reinstall torch torchvision torchaudio --index-url https://download.pytorch.org/whl/cu124
  ```

---

### 9. Port Conflict (Port 8800 Already in Use)
- `desktop_app.py` automatically detects in-use ports and binds to the next available free port (`8801`, `8802`, etc.).
- When running `uvicorn` manually, pass a different port (e.g., `--port 8890`) or set `$env:MK_PORT=8890`.

---

## 📄 License

This project is for personal, educational, and creative content creation. All third-party libraries (OpenAI Whisper, Microsoft Edge-TTS, FFmpeg) belong to their respective copyright holders.
