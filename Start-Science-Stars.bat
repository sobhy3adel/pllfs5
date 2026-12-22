@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
title Science Stars - Local Server
cd /d "%~dp0"

echo ========================================================
echo   Science Stars - Soccer Quiz Arena (Local Launcher)
echo ========================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js is not installed or not in PATH.
  echo Please install Node.js LTS from https://nodejs.org and try again.
  pause
  exit /b 1
)

if not exist ".env" (
  if exist ".env.example" (
    copy ".env.example" ".env" >nul
    echo [INFO] Created .env from .env.example.
    echo        Open .env and add your SUPABASE_URL and SUPABASE_KEY to load live questions.
    echo.
  )
)

if not exist "node_modules\.bin\tsx.cmd" (
  echo [INFO] Installing dependencies ^(first run only^)...
  call npm install
  if errorlevel 1 (
    echo [WARN] Standard npm install hit a conflict, retrying with --legacy-peer-deps...
    call npm install --legacy-peer-deps
    if errorlevel 1 (
      echo [ERROR] npm install failed. Check your internet connection and try again.
      pause
      exit /b 1
    )
  )
  echo.
)

echo [INFO] Starting server at http://localhost:3000 ...
echo [INFO] Keep this window open while playing. Press Ctrl+C to stop.
echo.

start "" /b cmd /c "timeout /t 3 /nobreak >nul && start http://localhost:3000"

call npm run dev
if errorlevel 1 (
  echo.
  echo [ERROR] Server stopped with an error.
  pause
  exit /b 1
)

endlocal
