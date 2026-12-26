@echo off
cd /d "%~dp0"
py -m http.server 8000
echo.
echo Foodie server stopped. Press any key to close this window.
pause >nul
