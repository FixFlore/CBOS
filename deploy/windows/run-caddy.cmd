@echo off
rem BertoOS HTTPS front (Caddy). Argument 1: the addresses to serve, e.g. "localhost, 192.168.1.20".
rem Caddy's data (local CA, certificates) is kept in data\caddy so its location is predictable.
cd /d "%~dp0..\.."
set "BERTOOS_HOSTS=%~1"
if not defined BERTOOS_HOSTS set "BERTOOS_HOSTS=localhost"
set "XDG_DATA_HOME=%cd%\data\caddy"
set "XDG_CONFIG_HOME=%cd%\data\caddy"
if not exist data\logs mkdir data\logs
tools\caddy.exe run --config deploy\Caddyfile --adapter caddyfile >> data\logs\caddy.log 2>&1
