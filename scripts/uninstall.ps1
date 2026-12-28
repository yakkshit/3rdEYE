Write-Host "Removing 3rdeye application, settings, caches, and downloaded models..."

Get-Process -Name "3rdeye" -ErrorAction SilentlyContinue | Stop-Process -Force

$uninstaller = "$env:LOCALAPPDATA\Programs\3rdeye\Uninstall 3rdeye.exe"
if (Test-Path $uninstaller) {
  Start-Process -FilePath $uninstaller -ArgumentList "/S" -Wait
}

if (Get-Command ollama -ErrorAction SilentlyContinue) {
  foreach ($m in @("qwen2.5-coder:3b", "qwen2.5-coder:7b", "qwen2.5-coder:14b", "moondream:latest", "llama3.2-vision:11b")) {
    ollama rm $m 2>$null
  }
}

Remove-Item -Recurse -Force -ErrorAction SilentlyContinue "$env:APPDATA\3rdeye"
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue "$env:LOCALAPPDATA\3rdeye-updater"

Write-Host "3rdeye completely removed with zero trace."
