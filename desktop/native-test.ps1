param([string]$Executable = 'target/release/lexicon.exe')
$ErrorActionPreference='Stop'
New-Item -ItemType Directory -Path qa -Force | Out-Null
$previousFolder = $env:WEBVIEW2_USER_DATA_FOLDER
$previousArguments = $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS
$app = $null
try {
  $env:WEBVIEW2_USER_DATA_FOLDER = Join-Path $PWD ('qa\wv-' + [guid]::NewGuid())
  $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS='--remote-debugging-port=0 --use-fake-device-for-media-stream'
  $app = Start-Process -FilePath (Resolve-Path $Executable) -PassThru -WindowStyle Hidden
  node native-test.mjs $env:WEBVIEW2_USER_DATA_FOLDER $app.Id
  $result=$LASTEXITCODE
} finally {
  $env:WEBVIEW2_USER_DATA_FOLDER = $previousFolder
  $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = $previousArguments
  if($app -and !$app.HasExited){ $null = $app.CloseMainWindow() }
}
exit $result
