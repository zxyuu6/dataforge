@echo off
title DATAFORGE AI Platform Launcher
cd /d "%~dp0"
echo =======================================================
echo          DATAFORGE AI - PLATFORM LAUNCHER
echo =======================================================
start "DATAFORGE Backend" cmd /c "start-backend.bat"
start "DATAFORGE Frontend" cmd /c "start-frontend.bat"
echo Frontend: http://localhost:3000
echo Backend:  http://localhost:8000/api/v1/docs
pause
