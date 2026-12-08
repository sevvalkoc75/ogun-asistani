@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Bilgisayarda deneme: http://localhost:5000
py -3 -m http.server 5000 --directory docs
pause
