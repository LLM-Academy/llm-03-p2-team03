@echo off
chcp 65001 >nul
title 뭐해먹장 열기
cd /d "%~dp0"
set "URL=http://localhost:8000/mobile/"

rem 이미 켜져 있으면 브라우저만 연다.
curl -s -m 2 "%URL%" | findstr /c:"manifest.webmanifest" >nul && goto open

set "PY="
python -c "import sys" >nul 2>&1 && set "PY=python"
if not defined PY py -c "import sys" >nul 2>&1 && set "PY=py"
if not defined PY goto nopython

echo 뭐해먹장을 켜는 중입니다...
start "뭐해먹장 서버 - 이 창을 닫으면 앱이 꺼집니다" /min %PY% -m http.server 8000 --bind 127.0.0.1
for /l %%i in (1,1,10) do (
  curl -s -m 1 "%URL%" | findstr /c:"manifest.webmanifest" >nul && goto open
  ping -n 2 127.0.0.1 >nul
)
echo.
echo 앱을 켜지 못했습니다. 다른 프로그램이 8000번을 쓰고 있을 수 있습니다.
echo 컴퓨터를 다시 켠 뒤 한 번 더 눌러 보세요.
pause
exit /b 1

:nopython
echo 파이썬이 없어서 켤 수 없습니다. https://www.python.org/downloads/ 에서 설치한 뒤 다시 누르세요.
pause
exit /b 1

:open
start "" "%URL%"
exit /b 0
