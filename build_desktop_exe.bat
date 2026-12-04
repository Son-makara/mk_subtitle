@echo off
title Build MK Subtitle Desktop Executable
cd /d "%~dp0"

set "BUILD_PY_CMD="
if exist "venv\Scripts\python.exe" (
    "venv\Scripts\python.exe" -c "import PyInstaller" >nul 2>nul && set BUILD_PY_CMD="venv\Scripts\python.exe"
)
if not defined BUILD_PY_CMD (
    for /f "delims=" %%P in ('where python 2^>nul') do (
        if not defined BUILD_PY_CMD (
            "%%P" -c "import PyInstaller" >nul 2>nul && set BUILD_PY_CMD="%%P"
        )
    )
)
if not defined BUILD_PY_CMD (
    where py >nul 2>nul && (
        for %%V in (-3.13 -3.12 -3.11 -3.14) do (
            if not defined BUILD_PY_CMD (
                py %%V -c "import PyInstaller" >nul 2>nul && set "BUILD_PY_CMD=py %%V"
            )
        )
    )
)
if not defined BUILD_PY_CMD (
    for %%D in ("%LocalAppData%\Programs\Python\Python313\python.exe" "%LocalAppData%\Programs\Python\Python312\python.exe" "%LocalAppData%\Programs\Python\Python311\python.exe") do (
        if not defined BUILD_PY_CMD if exist %%D (
            %%D -c "import PyInstaller" >nul 2>nul && set BUILD_PY_CMD=%%D
        )
    )
)
if not defined BUILD_PY_CMD (
    if exist "venv\Scripts\python.exe" (
        echo [INFO] PyInstaller is not installed in venv. Installing it now...
        "venv\Scripts\python.exe" -m pip install --upgrade pyinstaller
        if errorlevel 1 (
            echo [ERROR] Could not install PyInstaller. Check your internet connection and retry.
            if "%~1"=="" pause
            exit /b 1
        )
        set BUILD_PY_CMD="venv\Scripts\python.exe"
    ) else (
        set BUILD_PY_CMD=python
    )
)

%BUILD_PY_CMD% -u desktop_app.py --build

if "%~1"=="" pause
exit /b %ERRORLEVEL%
