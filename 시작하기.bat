@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js가 필요합니다. https://nodejs.org 에서 설치한 뒤 다시 눌러 주세요. & pause & exit /b 1)
if not exist node_modules call npm install || (pause & exit /b 1)
call npm run dev
pause
ㅋㅋㅋ ㅎㅎ ㅋ