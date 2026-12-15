@echo off
cd /d "%~dp0"
echo Starting PPIT Document ^& Contract Management System...
start "" http://localhost:8082
python -m uvicorn app:app --host 0.0.0.0 --port 8082
