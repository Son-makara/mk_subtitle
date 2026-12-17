#!/usr/bin/env bash
set -euo pipefail

# ============================================================
#   MK Subtitle & Dubbing Studio - Linux Launcher
# ============================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

MODE="web"
OPEN_BROWSER=true

for arg in "$@"; do
    case "$arg" in
        --desktop|-d)
            MODE="desktop"
            ;;
        --web|-w)
            MODE="web"
            ;;
        --dev)
            MODE="dev"
            ;;
        --no-browser)
            OPEN_BROWSER=false
            ;;
        -h|--help)
            echo "Usage: ./run.sh [OPTIONS]"
            echo ""
            echo "Options:"
            echo "  --web, -w       Start backend & open UI in browser (default)"
            echo "  --desktop, -d   Launch native pywebview window (requires GTK/WebKit2GTK)"
            echo "  --dev           Start backend with --reload for development"
            echo "  --no-browser    Do not auto-open browser in web/dev mode"
            echo "  -h, --help      Show this help message"
            exit 0
            ;;
        *)
            echo "[WARN] Unknown option: $arg"
            ;;
    esac
done

VENV_PY="$SCRIPT_DIR/venv/bin/python"
if [[ ! -x "$VENV_PY" ]]; then
    echo "[ERROR] Virtual environment not found at ./venv"
    echo "Please run ./setup.sh first."
    exit 1
fi

if [[ ! -d "$SCRIPT_DIR/frontend/dist" ]]; then
    echo "[WARN] frontend/dist not found. Building frontend..."
    if command -v npm >/dev/null 2>&1 && [[ -d "$SCRIPT_DIR/frontend" ]]; then
        pushd "$SCRIPT_DIR/frontend" >/dev/null
        npm install
        npm run build
        popd >/dev/null
    else
        echo "[ERROR] Cannot build frontend (npm or frontend/ missing). Run ./setup.sh first."
        exit 1
    fi
fi

if [[ "$MODE" == "desktop" ]]; then
    echo "[INFO] Launching desktop window (pywebview)..."
    exec "$VENV_PY" "$SCRIPT_DIR/desktop_app.py"
fi

HOST="${MK_HOST:-127.0.0.1}"
START_PORT="${MK_PORT:-8800}"

# Find an available TCP port starting from START_PORT
PORT="$("$VENV_PY" -c "
import socket, sys
host = sys.argv[1]
start = int(sys.argv[2])
for p in range(start, start + 50):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        if s.connect_ex((host, p)) != 0:
            print(p)
            sys.exit(0)
print(start)
" "$HOST" "$START_PORT")"

URL="http://${HOST}:${PORT}"

echo "============================================================"
echo "  MK Subtitle & Dubbing Studio"
echo "  URL: $URL"
echo "  Press Ctrl+C to stop."
echo "============================================================"

if [[ "$OPEN_BROWSER" == true ]] && [[ -n "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ]]; then
    (
        for _ in $(seq 1 40); do
            if "$VENV_PY" -c "import socket, sys; s = socket.socket(); s.settimeout(0.2); sys.exit(0 if s.connect_ex((sys.argv[1], int(sys.argv[2]))) == 0 else 1)" "$HOST" "$PORT" 2>/dev/null; then
                if command -v xdg-open >/dev/null 2>&1; then
                    xdg-open "$URL" >/dev/null 2>&1 || true
                fi
                exit 0
            fi
            sleep 0.25
        done
    ) &
fi

UVICORN_ARGS=(backend.app.main:app --host "$HOST" --port "$PORT")
if [[ "$MODE" == "dev" ]]; then
    UVICORN_ARGS+=(--reload)
fi

exec "$VENV_PY" -m uvicorn "${UVICORN_ARGS[@]}"
