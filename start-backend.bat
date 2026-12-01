@echo off
title DATAFORGE AI - FastAPI Backend Engine
cd /d "%~dp0backend"
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
pause
