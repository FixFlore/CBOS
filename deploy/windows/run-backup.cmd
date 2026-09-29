@echo off
rem Daily encrypted backup (BertoOS-Backup scheduled task). Output: data\backups\.
cd /d "%~dp0..\.."
if not exist data\logs mkdir data\logs
node node_modules\tsx\dist\cli.mjs --conditions=react-server scripts\backup.ts --label daily >> data\logs\backup.log 2>&1
