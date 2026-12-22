@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
title Deploy to Cloudflare Pages

echo ========================================================
echo   Cloudflare Pages - Safe Deployment Launcher
echo ========================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js is not installed. Download it from https://nodejs.org
  pause
  exit /b 1
)

where npm >nul 2>nul
if errorlevel 1 (
  echo [ERROR] npm was not found. Reinstall Node.js.
  pause
  exit /b 1
)

set /p PROJECT_NAME="Enter Cloudflare Pages project name (e.g. my-games): "
if "%PROJECT_NAME%"=="" set PROJECT_NAME=classroom-games

set /p CUSTOM_DOMAIN="Enter your free domain (optional, e.g. games.example.com or press Enter): "

echo.
echo [1/4] Installing dependencies...
call npm install
if errorlevel 1 (
  echo [ERROR] npm install failed.
  pause
  exit /b 1
)

echo.
echo [2/4] Building production frontend...
call npm run build
if errorlevel 1 (
  echo [ERROR] Build failed.
  pause
  exit /b 1
)

echo.
echo [3/4] Writing security headers to dist\_headers...
(
  echo /*
  echo   X-Frame-Options: DENY
  echo   X-Content-Type-Options: nosniff
  echo   Referrer-Policy: strict-origin-when-cross-origin
  echo   Permissions-Policy: camera=^(^), microphone=^(^), geolocation=^(^)
  if "%CUSTOM_DOMAIN%"=="" (
    echo   Content-Security-Policy: frame-ancestors 'none'; base-uri 'self'; form-action 'self'
  ) else (
    echo   Content-Security-Policy: frame-ancestors 'self' https://%CUSTOM_DOMAIN%; base-uri 'self'; form-action 'self'
  )
) > dist\_headers

echo /admin/*  /admin.html  200 > dist\_redirects
echo /admin    /admin.html  200 >> dist\_redirects
echo /*        /index.html  200 >> dist\_redirects

echo.
echo [4/4] Deploying dist folder to Cloudflare Pages (%PROJECT_NAME%)...
echo NOTE: A browser tab will open once to sign in to your Cloudflare account.
echo.
call npx wrangler pages deploy dist --project-name=%PROJECT_NAME% --branch=main
if errorlevel 1 (
  echo.
  echo [ERROR] Deployment failed. Run "npx wrangler login" and try again.
  pause
  exit /b 1
)

echo.
echo ========================================================
echo   Deployment complete!
echo   1. In Cloudflare Dashboard ^> Pages ^> %PROJECT_NAME% ^> Custom Domains
if not "%CUSTOM_DOMAIN%"=="" (
  echo      attach your domain: https://%CUSTOM_DOMAIN%
)
echo   2. Protect your backend API by setting ALLOWED_ORIGINS
if not "%CUSTOM_DOMAIN%"=="" (
  echo      to: https://%CUSTOM_DOMAIN%,https://%PROJECT_NAME%.pages.dev
)
echo ========================================================
echo.
pause
