@echo off
rem BertoOS app server. Listens on 127.0.0.1:3080 only (Caddy is the LAN listener).
rem Started at boot by the BertoOS-App scheduled task; restarts itself after a crash.
cd /d "%~dp0..\.."
if not exist data\logs mkdir data\logs
:loop
echo [%date% %time%] starting >> data\logs\server.log
node node_modules\next\dist\bin\next start --hostname 127.0.0.1 --port 3080 >> data\logs\server.log 2>&1
timeout /t 5 /nobreak >nul
goto loop
