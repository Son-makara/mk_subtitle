@echo off
title Build MK Subtitle Desktop Executable
cd /d "%~dp0"

if exist "venv\Scripts\python.exe" (
    "venv\Scripts\python.exe" desktop_app.py --build
) else (
    python desktop_app.py --build
)

if "%~1"=="" pause
exit /b %ERRORLEVEL%
