@echo off
chcp 65001 >nul
rem 시험을 모두 통과했을 때만 팀원이 보는 링크(https://mwohae-meokjang.vercel.app)에 올린다.
rem 올리지 않고 시험만 하려면: 뭐해먹장-올리기.bat check
cd /d "%~dp0"
echo [1/2] 시험하는 중입니다. 1분쯤 걸립니다.
node ..\test\planner.test.js 0/1 >nul || goto bad
node ..\test\mobile-check.js >nul || goto bad
if "%~1"=="check" (echo 시험 통과. 올리지는 않았습니다. & exit /b 0)
echo [2/2] 링크에 올리는 중입니다.
call npx --yes vercel@latest deploy --prod --yes || goto bad
echo.
echo 다 올렸습니다. 팀원에게 새로고침하라고 알려 주세요.
pause
exit /b 0
:bad
echo.
echo 시험이나 올리기에 실패해서 링크는 바꾸지 않았습니다.
if not "%~1"=="check" pause
exit /b 1
