$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
if ((Get-Content src-tauri/tauri.conf.json -Raw | ConvertFrom-Json).version -ne $version) {
  throw "Inconsistent package version"
}

npm ci --no-audit --no-fund
npm test
npm run tauri -- build --ci --bundles nsis -- --locked
$release = 'src-tauri/target/release'
$installer = @(Get-ChildItem "$release/bundle/nsis/*_x64-setup.exe")
if ($installer.Count -ne 1) { throw "Expected one NSIS installer" }

# Run a real WebView2 session, create the three sample windows, check their
# native styles, return to the editor, and require its explicit success code.
$process = Start-Process "$release/layerly.exe" -ArgumentList '--smoke-test' -PassThru
if (-not $process.WaitForExit(75000)) {
  $process.Kill()
  throw "Desktop smoke test timed out"
}
if ($process.ExitCode -ne 42) { throw "Desktop smoke test failed ($($process.ExitCode))" }
Write-Host "WebView2, three topmost windows, click-through styles and panel recovery passed."

New-Item -ItemType Directory out -Force | Out-Null
Copy-Item "$release/layerly.exe" "out/Layerly-$version-windows-x64.exe"
Copy-Item $installer[0].FullName "out/Layerly-$version-windows-x64-setup.exe"
Copy-Item RELEASE.md out/NOTES.md
"v$version" | Set-Content out/VERSION -Encoding utf8NoBOM
Get-ChildItem "out/Layerly-$version-*.exe" | Sort-Object Name | ForEach-Object {
  $sum = (Get-FileHash $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
  "$sum  $($_.Name)"
} | Tee-Object out/SHA256SUMS.txt
