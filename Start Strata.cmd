@echo off
title Strata
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo   Strata needs Node.js, which was not found on this computer.
  echo   Get it from https://nodejs.org and start Strata again.
  echo.
  pause
  exit /b 1
)
node server.js --open
if errorlevel 1 pause
