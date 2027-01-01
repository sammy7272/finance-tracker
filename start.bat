@echo off
title Silt
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo   Silt needs Node.js. Get it from https://nodejs.org, then open this file again.
  echo.
  pause
  exit /b 1
)

node --disable-warning=ExperimentalWarning start.mjs --open
if errorlevel 1 pause
