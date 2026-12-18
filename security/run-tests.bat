@echo off
chcp 65001 >nul
rem Запуск тестов безопасности. Двойной клик по этому файлу.
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo [!] Node.js не найден. Установите LTS-версию с https://nodejs.org и запустите файл снова.
  pause
  exit /b 1
)
echo Версия Node.js:
node -v
echo.

if not exist ".env" (
  copy ".env.example" ".env" >nul
  echo Создан .env из .env.example - при необходимости поменяйте адреса и пароль админа.
  echo.
)

echo Проверяю, что приложение запущено...
call npm.cmd run check --silent
if errorlevel 1 (
  pause
  exit /b 1
)

echo.
echo Запускаю 51 тест. Вывод сохранится в results\test-run.txt
call npm.cmd run test:report
echo.
echo Готово. Внимание: после теста 07-brute-force аккаунт admin заблокирован на 15 минут.
pause
