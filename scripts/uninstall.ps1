<#
.SYNOPSIS
  Uninstall Clean Feed from Steam Millennium on Windows.
.DESCRIPTION
  Removes clean-feed.star and cleans "clean-feed" from Millennium's enabledPlugins list.
  Never removes Millennium itself unless you explicitly choose to run the official uninstaller.
#>
param(
  [string]$SteamDir = ""
)

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

$PluginId = "clean-feed"
$MillenniumInstallerUrl = "https://github.com/SteamClientHomebrew/Installer/releases/latest/download/MillenniumInstaller-Windows.exe"

function Find-SteamDirectory([string]$Override) {
  if ($Override -and (Test-Path (Join-Path $Override "steam.exe"))) {
    return (Resolve-Path $Override).Path
  }

  $regCandidates = @(
    @{ Path = "HKCU:\Software\Valve\Steam"; Name = "SteamPath" },
    @{ Path = "HKLM:\SOFTWARE\WOW6432Node\Valve\Steam"; Name = "InstallPath" },
    @{ Path = "HKLM:\SOFTWARE\Valve\Steam"; Name = "InstallPath" }
  )

  foreach ($entry in $regCandidates) {
    try {
      $val = (Get-ItemProperty -Path $entry.Path -Name $entry.Name -ErrorAction SilentlyContinue).($entry.Name)
      if ($val) {
        $normalized = $val -replace "/", "\"
        if (Test-Path (Join-Path $normalized "steam.exe")) {
          return (Resolve-Path $normalized).Path
        }
      }
    } catch { }
  }

  foreach ($dir in @("C:\Program Files (x86)\Steam", "C:\Program Files\Steam")) {
    if (Test-Path (Join-Path $dir "steam.exe")) {
      return $dir
    }
  }

  $inputPath = Read-Host "Steam folder not found automatically. Enter your Steam installation path"
  if ($inputPath) {
    $trimmed = $inputPath.Trim('"')
    if (Test-Path (Join-Path $trimmed "steam.exe")) {
      return (Resolve-Path $trimmed).Path
    }
  }

  throw "Valid Steam installation not found (steam.exe missing)."
}

function Disable-PluginInConfig([string]$ConfigPath, [string]$Id) {
  if (-not (Test-Path $ConfigPath)) { return }
  try {
    $raw = Get-Content -Path $ConfigPath -Raw -Encoding UTF8
    $cfg = $raw | ConvertFrom-Json
    if ($null -ne $cfg.plugins -and $null -ne $cfg.plugins.enabledPlugins) {
      $filtered = @($cfg.plugins.enabledPlugins | Where-Object { $_ -ne $Id })
      $cfg.plugins.enabledPlugins = $filtered
      $json = $cfg | ConvertTo-Json -Depth 10
      [System.IO.File]::WriteAllText($ConfigPath, $json, (New-Object System.Text.UTF8Encoding($false)))
    }
  } catch { }
}

Write-Host ""
Write-Host "=== Clean Feed Uninstaller ===" -ForegroundColor Cyan

$steamRoot = Find-SteamDirectory $SteamDir
$targetFile = Join-Path $steamRoot "millennium\plugins\clean-feed.star"
$configPath = Join-Path $steamRoot "millennium\config\config.json"

if (Test-Path $targetFile) {
  Remove-Item -Path $targetFile -Force
  Write-Host "Removed: $targetFile" -ForegroundColor Green
} else {
  Write-Host "clean-feed.star was not found at $targetFile" -ForegroundColor Yellow
}

Disable-PluginInConfig $configPath $PluginId
Write-Host "Clean Feed uninstalled. Restart Steam to restore the default activity feed." -ForegroundColor Green

Write-Host ""
$removeMillennium = Read-Host "Also download and launch MillenniumInstaller-Windows.exe to uninstall Millennium (only if you use no other plugins/themes)? [y/N]"
if ($removeMillennium -match '^(y|yes)$') {
  $installerExe = Join-Path $env:TEMP "MillenniumInstaller-Windows.exe"
  try {
    Write-Host "Downloading official MillenniumInstaller-Windows.exe..." -ForegroundColor Cyan
    Invoke-WebRequest -UseBasicParsing -Uri $MillenniumInstallerUrl -OutFile $installerExe -TimeoutSec 60
    Write-Host "Launching Millennium Installer. Choose Uninstall in the setup window." -ForegroundColor Cyan
    $proc = Start-Process -FilePath $installerExe -PassThru
    if ($proc) { $proc.WaitForExit() }
  } finally {
    if (Test-Path $installerExe) { Remove-Item $installerExe -Force -ErrorAction SilentlyContinue }
  }
}
Write-Host ""
