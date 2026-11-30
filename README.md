# MK Movie - Subtitle & Dubbing Studio

> **Khmer AI Subtitle, Dubbing & Video Hard-Sub Studio**  
> An all-in-one desktop and web application for automated video transcription (OpenAI Whisper & faster-whisper), AI translation to Khmer (Google Translate & Gemini 2.5/3.0 Flash), pitch-matched Edge-TTS multi-character voice dubbing, vocal separation (UVR AI), interactive timeline range STT selection, CapCut-style studio effects (interactive delogo/blur box, anti-copyright mirror & zoom, episode badges, dynamic watermarks), and hardware-accelerated (AMD AMF / NVIDIA NVENC / CPU) multi-episode batch video rendering.

---

## ⚡ 1-Click All-in-One Setup (For Any New PC)

> [!TIP]
> **No manual software installation required!**  
> You do **not** need to manually search for or install Python, Node.js, FFmpeg, or CUDA first. Simply run **`setup.bat`** on your new PC and it will automatically check, download, install, and configure everything needed for all studio tools to function at 100%.

### How to Install:

1. **Download or Clone the Project**:
   ```powershell
   git clone https://github.com/your-username/mk_subtitle.git
   cd mk_subtitle
   ```
   *(Or download the ZIP from GitHub, right-click > **Extract All**, and open the folder)*.

2. **Double-click `setup.bat`**:
   - Simply double-click **`setup.bat`** in File Explorer (or run `.\setup.bat` in PowerShell).

3. **What `setup.bat` does automatically**:
   - 🔍 **Python**: Detects existing Python (3.10–3.12) or installs Python 3.11 with PATH configuration automatically.
   - 📦 **Node.js & npm**: Checks for Node.js LTS; installs it automatically if missing.
   - 🎥 **FFmpeg & FFprobe**: Automatically downloads and extracts official FFmpeg essentials directly into `tools\ffmpeg.exe` and `tools\ffprobe.exe`.
   - 🪟 **Microsoft Edge WebView2**: Verifies the desktop runtime is installed; installs silently if missing.
   - 🐍 **Virtual Environment (`venv`)**: Creates an isolated Python environment and installs all requirements (`requirements.txt`).
   - ⚡ **GPU Auto-Detection (CUDA)**: Automatically checks for an NVIDIA graphics card and installs CUDA 12.4 PyTorch acceleration (or optimizes for CPU/AMD AMF).
   - 🎨 **Frontend UI**: Automatically installs packages and builds the production React 19 / Vite interface (`frontend/dist`).
   - 🤖 **AI Models**: Verifies the UVR vocal separation model and pre-caches the Whisper AI speech model.
   - 🚀 **1-Click Launch**: Displays a health check summary and offers to launch the studio immediately!

---

## 🛠️ How All Studio Tools Function Out of the Box

Once `setup.bat` finishes, every feature in the studio is fully operational:

| Feature / Tool | Status After `setup.bat` | Hardware Acceleration |
| :--- | :--- | :--- |
| **🎙️ Speech-to-Text (STT)** | **Ready** — OpenAI Whisper & faster-whisper with Silero VAD | NVIDIA CUDA (4x speedup) or CPU INT8 |
| **🔍 Video OCR Hardsub Extractor** | **Ready** — Extract on-screen subtitles directly from video frames (RapidOCR) | 100% Offline ONNX Engine + Live ROI Preview |
| **🎯 Timeline Range STT** | **Ready** — Select missed speech with `Shift + Drag` | Instant Segment Extraction & Transcription |
| **🌐 Translation to Khmer** | **Ready** — 100% Free Google Translate + Google Gemini Flash API | Cloud API (Instant) |
| **🗣️ Multi-Character Dubbing**| **Ready** — Edge-TTS Neural voices (`Piseth`, `Sreymom`, Elder, Child, Villain) | Auto Lip-Sync & Pitch-Preserved Speed Fit |
| **🎵 UVR Vocal Separation** | **Ready** — MDX-Net AI Vocal & Background Music isolation | AI-Edge LiteRT / TFLite engine |
| **🎛️ CapCut Studio Tools** | **Ready** — Interactive Delogo Blur, Anti-Copyright, Ep Badges, Watermark | Real-time Video Canvas & GPU Burning |
| **🎬 Video Hardsub Burning** | **Ready** — High-speed video rendering with custom watermark & styles | AMD AMF (`h264_amf`) / NVIDIA NVENC / CPU |
| **🎞️ Batch Concat Demuxer** | **Ready** — Multi-episode merging without re-encoding in seconds | FFmpeg Stream Copy |
| **🖥️ Desktop Application** | **Ready** — Lightweight native Windows window with splash screen | Microsoft Edge WebView2 |

---

## 🎬 How to Run the Studio

### Option 1: Native Desktop Application (Recommended)

Simply double-click:
```text
run.bat
```
*(The launcher automatically detects your `venv` virtual environment and opens the clean native desktop window)*.

Or run directly from an activated terminal:
```powershell
python desktop_app.py
```

---

### Option 2: Web Browser & Development Mode

If you prefer using your default browser (Chrome, Edge, Brave) or want live code hot-reloading:

1. **Start the FastAPI Backend**:
   ```powershell
   .\venv\Scripts\Activate.ps1
   uvicorn backend.app.main:app --host 127.0.0.1 --port 8800 --reload
   ```

2. **Start the Frontend Vite Dev Server** *(in a second terminal)*:
   ```powershell
   cd frontend
   npm run dev
   ```

3. Open your browser and navigate to:  
   👉 **`http://localhost:5173`** (or `http://127.0.0.1:8800` for backend production bundle)

---

## ⚙️ Google Gemini AI Integration & Settings

The studio comes with **100% free built-in Google Translate** (no API key required).

If you want enhanced context-aware movie subtitle translations using Google Gemini:
1. Click **Settings (⚙️)** in the studio top bar.
2. Enter your **Google Gemini API Key** (Get free from [aistudio.google.com](https://aistudio.google.com/app/apikey)).
3. The studio automatically verifies the key and enables smart fallback across Gemini models:
   - `gemini-2.5-flash`
   - `gemini-3-flash-preview`
   - `gemini-3.1-flash-lite-preview`
4. The key is securely stored in local cache and `.env` for seamless offline/online workflows.

```ini
# .env (in project root - auto-updated by Settings Modal)
GEMINI_API_KEY=your_gemini_api_key_here
MK_HOST=127.0.0.1
MK_PORT=8800
MK_DEBUG=True
```

---

## 🌟 Studio Core Architecture & Workflow Flowchart

```mermaid
graph TD
    A["1. Multi-Video Queue\n(MP4, MKV, MOV Batch)"] --> B["2. AI Whisper STT\n(faster-whisper / Silero VAD)"]
    B --> C["3. F0 Vocal Pitch Classification\n(Male vs Female vs Personas)"]
    C --> D["4. AI Khmer Translation\n(Google Free / Gemini Flash API)"]
    D --> E["5. AI Dub-Fit & Speed-Stretch\n(Lip-Sync & Timing Optimization)"]
    E --> F["6. Microsoft Edge-TTS Dubbing\n(Piseth, Sreymom, Elder, Child, Villain)"]
    F --> G["7. Interactive Timeline Studio\n(Waveforms, Ripple Align, Range STT)"]
    G --> H["8. CapCut-Style Studio Effects\n(Delogo Blur, Watermark, Badges, Mirror)"]
    H --> I["9. High-Speed Video Rendering\n(AMD AMF GPU / NVENC / CPU)"]
```

---

## 🚀 Key Features & Studio Toolsets

### 1. 🎯 Timeline Range Selection & Targeted STT
- **Shift + Mouse Drag**: Hold `Shift` and drag across any section of the timeline where speech was missed or skipped to select a precise timeframe `[startTime, endTime]`.
- **`🎯 Range STT` Tool**: Toggle range selection mode with one click to select ranges using only the mouse.
- **Floating Range Action Bar**:
  - `🎙️ Transcribe STT`: Automatically cuts the audio segment, runs Whisper, translates to Khmer, and inserts new subtitle lines into the timeline.
  - `➕ Add Line`: Creates an empty subtitle block spanning the selected duration.
  - `Play`: Immediately jumps playhead to preview the selected audio slice.
  - **Draggable Boundary Handles**: Drag the left or right edges to fine-tune start/end timestamps down to milliseconds.
  - `🎙️ STT Line`: One-click re-transcribe for individual selected subtitle blocks.

### 2. 🔍 Video OCR: Hardsub Text Extractor (100% Offline RapidOCR)
- **Direct Video Pixel Subtitle Extraction**: Extract hardcoded Chinese, English, Thai, or foreign subtitles burned into video frames without relying on audio speech.
- **Interactive Subtitle ROI Bounding Box**: Fine-tune the subtitle detection area with presets (`Bottom Subtitle`, `Lower Half`, `Top Header`) or custom sliders (Top Y, Left X, Width, Height).
- **Instant Frame Test Preview**: Click `Test ROI` to see the exact cropped frame and detected text at the current cursor timestamp before running a full scan.
- **Auto-Clustering & Temporal Merging**: Intelligent string similarity matching merges consecutive matching frames into clean subtitle intervals.
- **Integrated Khmer Auto-Translate**: Automatically translates extracted text to Khmer via Google Translate or Gemini Flash and adds them directly to the Timeline.

### 3. 🎛️ CapCut-Style Unified Studio Tools Panel
Integrated directly beneath the video player with persistent auto-saving (`/api/settings/studio`):
- **🔲 Blur Box (Interactive Delogo)**: Drag-and-drop on-screen blur box to conceal foreign TV station watermarks. Supports Rectangle, Rounded Box, and Oval shapes with adjustable blur strength and borders.
- **🏷️ Watermark Branding**: Add custom logo images or styled channel text with opacity, positioning, and **Auto-Move Mode** (shifts positions every X seconds to bypass platform copyright fingerprinting).
- **🪞 Mirror & Shield Protection**: Horizontal flip, vertical flip, degree rotation, subtle zoom (e.g. 1.03x), and video speed adjustment to avoid copyright strikes.
- **📱 9:16 TikTok / Reels / Shorts Canvas Mode**: 1-click aspect ratio switcher between `16:9 Landscape`, `9:16 Vertical`, and `1:1 Square`. Features real-time canvas preview with Gaussian blurred background fill and seamless GPU rendering.
- **🔊 Audio & BGM Ducking**: Dynamic audio ducking that automatically softens background music when dubbed Khmer speech plays, plus custom MP3/WAV background music track support.
- **🎚️ Multi-Track Audio Mixer (DAW)**: Dedicated professional channel fader modal controlling Track A0 (Original Video Audio), Track B1 (Clean BGM / Music), Track A1 (Khmer Dubbed Voice), and Master Bus Output with Mute/Solo, dB indicators, animated VU meters, and presets.
- **🎨 Subtitle Style Presets**: 1-click styles (⭐ Yellow, ⬛ Box Dark, ⚪ White, ⚡ Anime, 🏆 Gold, 🩸 Red), font size slider, and vertical position offset.
- **🎬 Episode Badges**: Automatic episode overlay badges (e.g. `ភាគទី 01` / `EP 01`) with styled modern pills, cinema badges, and position anchors.
- **⚡ Tools & GPU Engine**: Switch instantly between **⚡ AMD AMF Hardware GPU Acceleration (`h264_amf`)** and **🖥️ CPU Software Encoding (`libx264`)**.

### 3. 👥 Series Cast Manager & Multi-Character Dubbing
- **🎭 Character Personas**: Assign roles to characters across episodes:
  - 👨 `Piseth` (Male Lead / Narrator)
  - 👩 `Sreymom` (Female Lead)
  - 👴 `Elder Male` (លោកតា / Wise Elder)
  - 👵 `Elder Female` (យាយចាស់ / Matriarch)
  - 🧒 `Child` (ក្មេងប្រុស / Youth)
  - 🦹 `Deep Villain` (តួអង្គកាច / Antagonist)
- **Cast Manager Modal**: Store character profiles in local storage for recurring multi-episode series.

### 4. ⚡ Audio Timing, Lip-Sync & Dub-Fit Engine
- **⚡ AI Dub-Fit Polish**: Re-phrases and condenses Khmer translations to match the exact duration of the original on-screen dialogue without sentence clipping.
- **🎯 Strict Lip-Sync**: Snaps all dubbed audio start times to align with character mouth movements on screen.
- **⚡ Auto Speed-Stretch Fit**: Calculates exact tempo multipliers to fit speech inside tight dialogue slots with zero pitch distortion.
- **⚠️ Overlaps & Ripple Align**: Detects speech collisions and auto-ripples downstream lines to prevent overlapping speech.
- **Auto-Merge Same Speaker Dialogue**: Automatically combines consecutive short lines spoken by the same character.

### 5. ⌨️ Pro-Studio Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| **`Space`** | Play / Pause Video & Timeline |
| **`Arrow Left / Right`** | Step 0.1s backward / forward (`Shift` for 1.0s) |
| **`Ctrl + Mouse Wheel`** | Smooth Zoom Timeline (100% to 800%) |
| **`Shift + Mouse Drag`** | Select Timeline Range for Whisper STT |
| **`Ctrl + Enter`** | Add New Subtitle Line at Current Playhead |
| **`Ctrl + M`** | Merge Selected Subtitle Lines |
| **`Ctrl + T`** | Translate Subtitles to Khmer |
| **`Ctrl + E`** | One-Click Render Video (AMF GPU / CPU) |
| **`Ctrl + Space`** | Preview Audio of Selected Subtitle Line |
| **`L`** | Toggle Continuous Loop Playback for Selected Line |
| **`F`** | Toggle Fullscreen Video Player |

---

## 📁 Project Directory Structure

```text
mk_subtitle/
├── setup.bat                     # ⚡ 1-Click All-in-One Automated Setup (Run this first!)
├── setup.ps1                     # Complete PowerShell setup engine
├── run.bat                       # Quick desktop launcher (venv-aware)
├── desktop_app.py                # Native PyWebView desktop launcher
├── requirements.txt              # Backend Python dependencies
├── backend/
│   ├── app/
│   │   ├── main.py               # FastAPI application & REST endpoints
│   │   ├── config.py             # System paths, storage & FFmpeg discovery
│   │   ├── models/               # Pydantic schemas (subtitles, requests)
│   │   └── services/
│   │       ├── whisper_stt.py    # OpenAI Whisper & faster-whisper with range STT
│   │       ├── translator.py     # Gemini & Google Translate services
│   │       ├── tts_engine.py     # Edge-TTS multi-voice synthesis & pitch shifting
│   │       ├── audio_mixer.py    # BGM auto-ducking & vocal mixing
│   │       ├── vocal_separator.py# UVR vocal & BGM isolation
│   │       └── ffmpeg_runner.py  # Hard-sub burning, delogo blur, AMF GPU encoder
├── frontend/
│   ├── src/
│   │   ├── components/           # UI components (Timeline, Queue, ExportModal, CastManagerModal)
│   │   ├── utils/                # Time formatting, audio aligner & theme helpers
│   │   ├── App.jsx               # Main React Studio layout & state
│   │   └── main.jsx              # React DOM entry
│   ├── dist/                     # Compiled production UI bundle (served by backend)
│   └── package.json              # Vite & React dependencies
├── storage/                      # Audio cache, uploads & rendered exports
├── assets/                       # Branding logos & app icons
├── tools/                        # FFmpeg & FFprobe binaries (ffmpeg.exe, ffprobe.exe)
├── models/                       # UVR model & Whisper weights
└── README.md                     # Documentation
```

---

## 🔧 Advanced: Manual Step-by-Step Installation

If you prefer installing tools manually without using `setup.bat`:

<details>
<summary><b>Click to expand manual setup instructions</b></summary>

### 1. Prerequisites Download Links:
- **Python**: [python.org/downloads](https://www.python.org/downloads/) (3.10–3.12, remember to check `[X] Add python.exe to PATH`).
- **Node.js**: [nodejs.org](https://nodejs.org/) (LTS version).
- **FFmpeg**: [gyan.dev/ffmpeg/builds](https://www.gyan.dev/ffmpeg/builds/) (extract `ffmpeg.exe` and `ffprobe.exe` into `tools/`).
- **Git**: [git-scm.com](https://git-scm.com/).

Or install all at once via Windows Package Manager:
```powershell
winget install -e --id Python.Python.3.11 --override "/passive InstallAllUsers=1 PrependPath=1"
winget install -e --id OpenJS.NodeJS.LTS
winget install -e --id Gyan.FFmpeg
winget install -e --id Microsoft.EdgeWebView2Runtime
```

### 2. Manual Commands:
```powershell
# 1. Create and activate virtual environment
python -m venv venv
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\venv\Scripts\Activate.ps1

# 2. Install backend dependencies
python -m pip install --upgrade pip
pip install -r requirements.txt

# (Optional: If NVIDIA GPU, install CUDA PyTorch):
# pip install torch torchvision torchaudio --index-url https://download.pytorch.org/whl/cu124

# 3. Build frontend bundle
cd frontend
npm install
npm run build
cd ..

# 4. Launch Studio
.\run.bat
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
- **Symptom**: Windows displays *"Windows protected your PC"* when launching `setup.bat`.
- **Solution**: Click **More info** > **Run anyway**. This appears because `setup.bat` was downloaded from the internet.

---

### 3. Blank or White Screen in Desktop Window
- **Solution**:
  1. Ensure the frontend has been compiled:
     ```powershell
     cd frontend
     npm run build
     cd ..
     ```
  2. Verify **Microsoft Edge WebView2 Runtime** is installed. `setup.bat` installs it automatically, or download from [Microsoft Edge WebView2](https://developer.microsoft.com/en-us/microsoft-edge/webview2/).

---

### 4. GPU Acceleration (CUDA) Check
- Check whether PyTorch recognizes your NVIDIA GPU:
  ```powershell
  .\venv\Scripts\python.exe -c "import torch; print('CUDA available:', torch.cuda.is_available(), 'Device:', torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'CPU')"
  ```
  If `CUDA available: False` on an NVIDIA GPU, reinstall CUDA PyTorch:
  ```powershell
  .\venv\Scripts\pip.exe install --force-reinstall torch torchvision torchaudio --index-url https://download.pytorch.org/whl/cu124
  ```

---

### 5. Port Conflict (Port 8800 Already in Use)
- `desktop_app.py` automatically detects in-use ports and binds to the next available free port (8801, 8802, etc.). You can also specify a custom port in `.env`:
  ```ini
  MK_PORT=8890
  ```

---

## 📄 License

This project is for personal, educational, and creative content creation. All third-party libraries (OpenAI Whisper, Microsoft Edge-TTS, FFmpeg) belong to their respective copyright holders.
