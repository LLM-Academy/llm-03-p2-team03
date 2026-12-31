@echo off
chcp 65001 >nul
rem main에 push하면 https://llm-03-p2-team03-mvp.vercel.app/mobile/ 에 자동으로 올라간다. push 전에 이 파일로 시험한다.
rem 이 파일은 시험만 하고 직접 올리지 않는다. 창을 멈추지 않으려면: 뭐해먹장-올리기.bat check
cd /d "%~dp0"
echo 시험하는 중입니다. 1분쯤 걸립니다.
node ..\test\planner.test.js 0/1 >nul || goto bad
node ..\test\mobile-check.js >nul || goto bad
echo.
echo 시험 통과. 이제 main에 push하면 링크에 자동으로 올라갑니다.
if not "%~1"=="check" pause
exit /b 0
:bad
echo.
echo 시험에 실패했습니다. 고치기 전에는 push하지 마세요.
if not "%~1"=="check" pause
exit /b 1
