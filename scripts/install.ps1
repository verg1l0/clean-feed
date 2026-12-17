<#
.SYNOPSIS
  Install or update Clean Feed for Steam Millennium on Windows.
.DESCRIPTION
  Transparent installer/updater for Clean Feed (https://github.com/verg1l0/clean-feed):
  1. Locates your Steam installation via the Windows registry.
  2. Installs clean-feed.star from a local file (if provided or next to this script) or the latest GitHub Release.
  3. Enables "clean-feed" in Millennium's config.json (creating a minimal config that Millennium merges with its defaults on first launch).
  4. If Millennium is not installed yet, downloads and launches the official MillenniumInstaller-Windows.exe so Clean Feed is already enabled when Steam starts.
#>
param(
  [string]$FilePath = "",
  [string]$SteamDir = ""
)

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

$PluginId = "clean-feed"
$ReleaseUrl = "https://github.com/verg1l0/clean-feed/releases/latest/download/clean-feed.star"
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

function Test-MillenniumInstalled([string]$SteamRoot) {
  return (Test-Path (Join-Path $SteamRoot "millennium\bin")) -or
         (Test-Path (Join-Path $SteamRoot "wsock32.dll")) -or
         (Test-Path (Join-Path $SteamRoot "millennium.dll"))
}

function Enable-PluginInConfig([string]$ConfigPath, [string]$Id) {
  try {
    $configDir = Split-Path -Path $ConfigPath -Parent
    if (-not (Test-Path $configDir)) {
      New-Item -ItemType Directory -Path $configDir -Force | Out-Null
    }
    if (Test-Path $ConfigPath) {
      $raw = Get-Content -Path $ConfigPath -Raw -Encoding UTF8
      $cfg = $raw | ConvertFrom-Json
    } else {
      $cfg = [PSCustomObject]@{}
    }
    if ($null -eq $cfg.plugins) {
      $cfg | Add-Member -NotePropertyName "plugins" -NotePropertyValue ([PSCustomObject]@{ enabledPlugins = @() }) -Force
    }
    $list = @()
    if ($null -ne $cfg.plugins.enabledPlugins) {
      $list = @($cfg.plugins.enabledPlugins)
    }
    if ($list -notcontains $Id) {
      $list += $Id
      $cfg.plugins.enabledPlugins = $list
      $json = $cfg | ConvertTo-Json -Depth 10
      [System.IO.File]::WriteAllText($ConfigPath, $json, (New-Object System.Text.UTF8Encoding($false)))
    }
    return $true
  } catch {
    return $false
  }
}

Write-Host ""
Write-Host "=== Clean Feed Installer ===" -ForegroundColor Cyan

$steamRoot = Find-SteamDirectory $SteamDir
Write-Host "Steam directory: $steamRoot"

$needsMillennium = -not (Test-MillenniumInstalled $steamRoot)
if ($needsMillennium) {
  Write-Host ""
  Write-Host "Millennium (open-source Steam plugin framework, https://steambrew.app) is not installed yet." -ForegroundColor Yellow
  $answer = Read-Host "Install Clean Feed and launch the official MillenniumInstaller-Windows.exe? [Y/n]"
  if ($answer -match '^(n|no)$') {
    Write-Host "Cancelled. Install Millennium from https://steambrew.app first, then re-run this script."
    return
  }
} else {
  Write-Host "Millennium detected." -ForegroundColor Green
}

$pluginsDir = Join-Path $steamRoot "millennium\plugins"
if (-not (Test-Path $pluginsDir)) {
  New-Item -ItemType Directory -Path $pluginsDir -Force | Out-Null
}

$targetFile = Join-Path $pluginsDir "clean-feed.star"
$localCandidate = ""
if ($FilePath -and (Test-Path $FilePath)) {
  $localCandidate = (Resolve-Path $FilePath).Path
} elseif ($PSScriptRoot) {
  $sibling = Join-Path $PSScriptRoot "clean-feed.star"
  if (Test-Path $sibling) {
    $localCandidate = $sibling
  }
}

if ($localCandidate) {
  Write-Host "Installing from local file: $localCandidate" -ForegroundColor Cyan
  Copy-Item -Path $localCandidate -Destination $targetFile -Force
} else {
  Write-Host "Downloading latest clean-feed.star from GitHub Releases..." -ForegroundColor Cyan
  $tempFile = "$targetFile.tmp"
  try {
    Invoke-WebRequest -UseBasicParsing -Uri $ReleaseUrl -OutFile $tempFile -TimeoutSec 30
    $size = (Get-Item $tempFile).Length
    if ($size -lt 10240) {
      throw "Downloaded file looks incomplete ($size bytes)."
    }
    Move-Item -Path $tempFile -Destination $targetFile -Force
  } catch {
    if (Test-Path $tempFile) { Remove-Item $tempFile -Force -ErrorAction SilentlyContinue }
    Write-Host ""
    Write-Host "Download failed: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host "Check your network/proxy, or manually place clean-feed.star into: $pluginsDir" -ForegroundColor Yellow
    return
  }
}

$configPath = Join-Path $steamRoot "millennium\config\config.json"
$enabled = Enable-PluginInConfig $configPath $PluginId

Write-Host "Clean Feed installed -> $targetFile" -ForegroundColor Green

if ($needsMillennium) {
  $installerExe = Join-Path $env:TEMP "MillenniumInstaller-Windows.exe"
  try {
    Write-Host "Downloading official MillenniumInstaller-Windows.exe..." -ForegroundColor Cyan
    Invoke-WebRequest -UseBasicParsing -Uri $MillenniumInstallerUrl -OutFile $installerExe -TimeoutSec 60
    Write-Host "Launching Millennium Installer. Complete setup to finish; Clean Feed will be enabled automatically when Steam starts." -ForegroundColor Cyan
    $proc = Start-Process -FilePath $installerExe -PassThru
    if ($proc) { $proc.WaitForExit() }
  } finally {
    if (Test-Path $installerExe) { Remove-Item $installerExe -Force -ErrorAction SilentlyContinue }
  }
  if (-not (Test-MillenniumInstalled $steamRoot)) {
    Write-Host "Millennium installation was not detected. Finish installing Millennium to activate Clean Feed." -ForegroundColor Yellow
    return
  }
  Write-Host ""
  Write-Host "All set! Clean Feed is installed and enabled." -ForegroundColor Green
} else {
  Write-Host ""
  if ($enabled) {
    Write-Host "Enabled automatically in Millennium config. Restart Steam to apply." -ForegroundColor Green
  } else {
    Write-Host "Restart Steam, then enable Clean Feed under Steam -> Millennium -> Plugins." -ForegroundColor Yellow
  }
}
Write-Host ""
