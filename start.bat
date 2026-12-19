@echo off
chcp 65001 >nul
rem Запуск финальной версии: сначала бэкенд (http://localhost:4000), потом фронтенд (http://localhost:3000).
rem Нужны Node.js 20.9+ и запущенный PostgreSQL (см. README.md).
cd /d "%~dp0"

cd backend
if not exist "node_modules" call npm.cmd install
if not exist ".env" copy .env.example .env >nul
call npm.cmd run db:migrate || goto :dberror
call npm.cmd run db:seed || goto :dberror
start "Baklazhan API" cmd /k npm.cmd start
cd ..\frontend
if not exist "node_modules\next" call npm.cmd install
start "" http://localhost:3000
call npm.cmd run dev
pause
exit /b 0

:dberror
echo.
echo [!] Не удалось подключиться к PostgreSQL. Запустите базу: docker compose up -d (в папке backend)
echo     или создайте пользователя и базу вручную (README.md, раздел «Запуск»).
pause
exit /b 1
