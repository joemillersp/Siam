@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\Start-Siam.ps1"
if errorlevel 1 (
  echo.
  echo Siam could not start. Review the message above.
  pause
)
