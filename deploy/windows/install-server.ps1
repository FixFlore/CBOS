#Requires -RunAsAdministrator
# BertoOS server setup on Windows. Run ONCE, by an administrator, in an elevated PowerShell:
#   powershell -ExecutionPolicy Bypass -File deploy\windows\install-server.ps1 -Hosts "localhost, 192.168.1.20"
# It changes system settings, so a person runs it (never automated):
#   1. scheduled tasks (run as SYSTEM): BertoOS-App + BertoOS-Caddy at boot, BertoOS-Backup daily 21:00
#   2. firewall: TCP 80/443 inbound from the local subnet only (Private/Domain networks)
#   3. trusts the BertoOS local root certificate on THIS computer and copies it to data\bertoos-root-ca.crt
# Safe to re-run (tasks and the firewall rule are replaced).
param([Parameter(Mandatory)][string]$Hosts)
$ErrorActionPreference = "Stop"
$root = (Resolve-Path "$PSScriptRoot\..\..").Path
$w = "$root\deploy\windows"
foreach ($f in "$root\tools\caddy.exe", "$root\.next\BUILD_ID", "$root\.env.local") {
  if (-not (Test-Path $f)) { throw "Missing $f - see README section 'Server'." }
}

$sys = New-ScheduledTaskPrincipal -UserId "SYSTEM" -LogonType ServiceAccount -RunLevel Highest
$keep = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -StartWhenAvailable `
  -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
$boot = New-ScheduledTaskTrigger -AtStartup
# The .cmd files are run directly (not via "cmd /c"), which mangles more than two quotes.
function Task($name, $script, $arguments, $trigger, $settings) {
  $a = @{ Execute = "$w\$script"; WorkingDirectory = $root }
  if ($arguments) { $a.Argument = $arguments }
  Register-ScheduledTask -TaskName $name -Action (New-ScheduledTaskAction @a) -Trigger $trigger `
    -Principal $sys -Settings $settings -Force | Out-Null
  Write-Host "Task $name registered"
}
Task "BertoOS-App" "run-server.cmd" $null $boot $keep
Task "BertoOS-Caddy" "run-caddy.cmd" "`"$Hosts`"" $boot $keep
Task "BertoOS-Backup" "run-backup.cmd" $null (New-ScheduledTaskTrigger -Daily -At "21:00") `
  (New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries)

Get-NetFirewallRule -DisplayName "BertoOS HTTPS (LAN only)" -ErrorAction SilentlyContinue | Remove-NetFirewallRule
New-NetFirewallRule -DisplayName "BertoOS HTTPS (LAN only)" -Direction Inbound -Protocol TCP `
  -LocalPort 80, 443 -RemoteAddress LocalSubnet -Profile Private, Domain -Action Allow | Out-Null
Write-Host "Firewall rule added (80/443, local subnet, Private/Domain networks)"

Start-ScheduledTask "BertoOS-App"
Start-ScheduledTask "BertoOS-Caddy"
$ca = "$root\data\caddy\caddy\pki\authorities\local\root.crt"
for ($i = 0; $i -lt 30 -and -not (Test-Path $ca); $i++) { Start-Sleep 1 }
if (-not (Test-Path $ca)) { throw "Caddy did not create its root certificate - see data\logs\caddy.log" }
Copy-Item $ca "$root\data\bertoos-root-ca.crt" -Force
Import-Certificate -FilePath $ca -CertStoreLocation Cert:\LocalMachine\Root | Out-Null
Write-Host "Root certificate trusted here and copied to data\bertoos-root-ca.crt (install it on staff devices)"
Write-Host "Done. Open https://$(($Hosts -split ',')[0].Trim())/api/health"
