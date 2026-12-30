@echo off
title Ivaylo Zlatarev website - close this window to stop
cd /d "%~dp0"
set PORT=8123
set URL=http://localhost:%PORT%/

py -3 -c "import http.server" >nul 2>nul && set "RUN=py -3 tools\serve.py %PORT%" && goto go
python -c "import http.server" >nul 2>nul && set "RUN=python tools\serve.py %PORT%" && goto go
node -v >nul 2>nul && set "RUN=node tools\serve.js %PORT%" && goto go

echo The site needs a small local server, and neither Python nor Node is installed.
echo Install Python from https://www.python.org/downloads/ and start this file again.
pause
exit /b

:go
echo The site is at %URL%
echo Keep this window open while you look at it. Close it to stop.
start "" /b cmd /c "ping -n 3 127.0.0.1 >nul & start chrome %URL% || start %URL%"
%RUN%
echo.
echo The server stopped. If it says the port is in use, the site is already running at %URL%
pause
