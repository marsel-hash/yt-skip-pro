param(
    [string]$Version = "1.3.0"
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$dist = Join-Path $root "dist"
New-Item -ItemType Directory -Force -Path $dist | Out-Null

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$commonFiles = @(
    "rules.json",
    "inject.js",
    "background.js",
    "content.js",
    "styles.css",
    "popup.html",
    "popup.css",
    "popup.js",
    "icons/icon16.png",
    "icons/icon48.png",
    "icons/icon128.png"
)

function New-ExtensionArchive {
    param(
        [string]$OutPath,
        [string]$ManifestSource
    )
    if (Test-Path $OutPath) { Remove-Item $OutPath -Force }
    $zip = [System.IO.Compression.ZipFile]::Open($OutPath, [System.IO.Compression.ZipArchiveMode]::Create)
    try {
        [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
            $zip, (Join-Path $root $ManifestSource), "manifest.json"
        ) | Out-Null
        foreach ($rel in $commonFiles) {
            $full = Join-Path $root ($rel -replace "/", "\")
            [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $full, $rel) | Out-Null
        }
    } finally {
        $zip.Dispose()
    }
}

$chromeZip = Join-Path $dist "yt-skip-pro-v$Version-chrome.zip"
$firefoxZip = Join-Path $dist "yt-skip-pro-v$Version-firefox.zip"
$firefoxXpi = Join-Path $dist "yt-skip-pro-v$Version-firefox.xpi"

New-ExtensionArchive -OutPath $chromeZip -ManifestSource "manifest.json"
New-ExtensionArchive -OutPath $firefoxZip -ManifestSource "manifest.firefox.json"
Copy-Item $firefoxZip $firefoxXpi -Force

Write-Host "Built:"
Write-Host " - $chromeZip"
Write-Host " - $firefoxZip"
Write-Host " - $firefoxXpi"
