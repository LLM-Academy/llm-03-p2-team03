@echo off
chcp 65001 >nul
rem 사용자처럼 시험해 보기: 앱과 통계 서버를 내 컴퓨터에서 켜고 브라우저를 연다.
rem 끌 때는 "뭐해먹장 통계 시험 서버" 창을 닫는다. 기록은 jiwon\.local 에만 남는다.
cd /d "%~dp0.."
start "뭐해먹장 통계 시험 서버" cmd /k node dev\server.mjs
timeout /t 2 >nul
start "" http://localhost:8787/dev
start "" http://localhost:8787/mobile/
