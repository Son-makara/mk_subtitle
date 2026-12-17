#!/usr/bin/env bash
set -euo pipefail

# ============================================================
#   MK Subtitle & Dubbing Studio - Linux Setup Script
# ============================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

AUTO_YES=false
SKIP_MODELS=false

for arg in "$@"; do
    case "$arg" in
        -y|--yes) AUTO_YES=true ;;
        --skip-models) SKIP_MODELS=true ;;
        -h|--help)
            echo "Usage: ./setup.sh [OPTIONS]"
            echo ""
            echo "Options:"
            echo "  -y, --yes       Automatically install missing system packages via sudo"
            echo "  --skip-models   Skip optional pre-caching of Whisper/AI models"
            echo "  -h, --help      Show this help message"
            exit 0
            ;;
        *)
            echo "[WARN] Unknown option: $arg"
            ;;
    esac
done

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m'

info()    { echo -e "${CYAN}[INFO]${NC} $*"; }
success() { echo -e "${GREEN}[OK]${NC} $*"; }
warn()    { echo -e "${YELLOW}[WARN]${NC} $*"; }
error()   { echo -e "${RED}[ERROR]${NC} $*" >&2; }

echo "============================================================"
echo "  MK Subtitle & Dubbing Studio - Linux Setup"
echo "============================================================"
echo ""

OS_NAME="$(uname -s)"
if [[ "$OS_NAME" != "Linux" ]]; then
    warn "Detected OS '$OS_NAME'. This script is intended for Linux."
fi

# ------------------------------------------------------------
# 1. Detect package manager
# ------------------------------------------------------------
PKG_MGR=""
if command -v apt-get >/dev/null 2>&1; then
    PKG_MGR="apt"
elif command -v dnf >/dev/null 2>&1; then
    PKG_MGR="dnf"
elif command -v pacman >/dev/null 2>&1; then
    PKG_MGR="pacman"
elif command -v zypper >/dev/null 2>&1; then
    PKG_MGR="zypper"
fi

# ------------------------------------------------------------
# 2. Check required system dependencies
# ------------------------------------------------------------
MISSING_PKGS=()

# Python 3.10+
PYTHON_BIN=""
for candidate in python3.12 python3.11 python3.10 python3; do
    if command -v "$candidate" >/dev/null 2>&1; then
        if "$candidate" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)' 2>/dev/null; then
            PYTHON_BIN="$candidate"
            break
        fi
    fi
done

if [[ -z "$PYTHON_BIN" ]]; then
    warn "Python 3.10+ not found."
    MISSING_PKGS+=("python3")
else
    PY_VER="$("$PYTHON_BIN" -c 'import sys; print(f"{sys.version_info.major}.{sys.version_info.minor}.{sys.version_info.micro}")')"
    success "Python $PY_VER detected ($PYTHON_BIN)."
fi

# Check python3-venv module
if [[ -n "$PYTHON_BIN" ]]; then
    if ! "$PYTHON_BIN" -m venv --help >/dev/null 2>&1; then
        warn "Python venv module is missing."
        if [[ "$PKG_MGR" == "apt" ]]; then
            PY_MM="$("$PYTHON_BIN" -c 'import sys; print(f"{sys.version_info.major}.{sys.version_info.minor}")')"
            MISSING_PKGS+=("python${PY_MM}-venv" "python3-venv")
        else
            MISSING_PKGS+=("python3-venv")
        fi
    fi
fi

# Node.js & npm
if command -v node >/dev/null 2>&1 && command -v npm >/dev/null 2>&1; then
    success "Node.js $(node --version) and npm $(npm --version) detected."
else
    warn "Node.js and/or npm not found."
    MISSING_PKGS+=("nodejs" "npm")
fi

# FFmpeg & FFprobe
if command -v ffmpeg >/dev/null 2>&1 && command -v ffprobe >/dev/null 2>&1; then
    success "FFmpeg and FFprobe detected."
else
    warn "FFmpeg and/or FFprobe not found."
    MISSING_PKGS+=("ffmpeg")
fi

# Khmer fonts (recommended for subtitle rendering/burning)
if command -v fc-list >/dev/null 2>&1; then
    if [[ -z "$(fc-list :lang=km 2>/dev/null | head -n 1)" ]]; then
        warn "No Khmer fonts detected (needed for Khmer subtitle burning)."
        if [[ "$PKG_MGR" == "apt" ]]; then
            MISSING_PKGS+=("fonts-khmeros" "fonts-noto-core")
        elif [[ "$PKG_MGR" == "dnf" ]]; then
            MISSING_PKGS+=("google-noto-sans-khmer-fonts")
        elif [[ "$PKG_MGR" == "pacman" ]]; then
            MISSING_PKGS+=("noto-fonts")
        fi
    else
        success "Khmer fonts detected."
    fi
fi

# Offer to install missing system packages
if [[ ${#MISSING_PKGS[@]} -gt 0 ]]; then
    echo ""
    warn "Missing system packages: ${MISSING_PKGS[*]}"
    if [[ -n "$PKG_MGR" ]]; then
        DO_INSTALL=false
        if [[ "$AUTO_YES" == true ]]; then
            DO_INSTALL=true
        else
            read -r -p "Install missing packages using $PKG_MGR (requires sudo)? [y/N]: " reply
            if [[ "$reply" =~ ^[Yy]$ ]]; then
                DO_INSTALL=true
            fi
        fi

        if [[ "$DO_INSTALL" == true ]]; then
            case "$PKG_MGR" in
                apt)
                    sudo apt-get update
                    sudo apt-get install -y "${MISSING_PKGS[@]}"
                    ;;
                dnf)
                    sudo dnf install -y "${MISSING_PKGS[@]}"
                    ;;
                pacman)
                    sudo pacman -Sy --noconfirm "${MISSING_PKGS[@]}"
                    ;;
                zypper)
                    sudo zypper install -y "${MISSING_PKGS[@]}"
                    ;;
            esac
            # Re-resolve PYTHON_BIN if it was just installed
            if [[ -z "$PYTHON_BIN" ]]; then
                for candidate in python3.12 python3.11 python3.10 python3; do
                    if command -v "$candidate" >/dev/null 2>&1 && "$candidate" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)' 2>/dev/null; then
                        PYTHON_BIN="$candidate"
                        break
                    fi
                done
            fi
        else
            error "Please install the missing packages above and re-run ./setup.sh"
            exit 1
        fi
    else
        error "Could not detect a supported package manager (apt/dnf/pacman/zypper)."
        error "Please install manually: ${MISSING_PKGS[*]}"
        exit 1
    fi
fi

if [[ -z "$PYTHON_BIN" ]]; then
    error "Python 3.10+ is required."
    exit 1
fi

# ------------------------------------------------------------
# 3. Create / Update Python Virtual Environment
# ------------------------------------------------------------
echo ""
info "Setting up Python virtual environment (./venv)..."
if [[ ! -d "$SCRIPT_DIR/venv" ]]; then
    "$PYTHON_BIN" -m venv "$SCRIPT_DIR/venv"
    success "Created virtual environment."
else
    success "Using existing virtual environment."
fi

VENV_PY="$SCRIPT_DIR/venv/bin/python"
VENV_PIP="$SCRIPT_DIR/venv/bin/pip"

info "Upgrading pip..."
"$VENV_PY" -m pip install --upgrade pip

info "Installing Python dependencies from requirements.txt..."
"$VENV_PIP" install -r "$SCRIPT_DIR/requirements.txt"
success "Python dependencies installed."

# ------------------------------------------------------------
# 4. Install & Build Frontend
# ------------------------------------------------------------
echo ""
info "Installing frontend dependencies & building UI..."
if [[ -d "$SCRIPT_DIR/frontend" ]]; then
    pushd "$SCRIPT_DIR/frontend" >/dev/null
    npm install
    npm run build
    popd >/dev/null
    success "Frontend built successfully (frontend/dist)."
else
    error "frontend/ directory not found!"
    exit 1
fi

# ------------------------------------------------------------
# 5. Ensure Storage Directories Exist
# ------------------------------------------------------------
mkdir -p "$SCRIPT_DIR/storage/uploads" \
         "$SCRIPT_DIR/storage/audio_cache" \
         "$SCRIPT_DIR/storage/exports" \
         "$SCRIPT_DIR/storage/logs"

echo ""
echo "============================================================"
success "Setup completed successfully!"
echo "============================================================"
echo ""
echo "To start MK Subtitle & Dubbing Studio:"
echo "  ./run.sh            # Start server & open in web browser (recommended)"
echo "  ./run.sh --desktop  # Launch native pywebview window (requires GTK/WebKit2GTK)"
echo ""
