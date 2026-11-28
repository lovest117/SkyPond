@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0fix-permissions.ps1" -Action Auto -NoPause
if errorlevel 1 (
  echo.
  echo 修复未完成：请查看 %LOCALAPPDATA%\SkyPond\error.log，或对照 常见问题解决方案.md。
  pause
)
endlocal
