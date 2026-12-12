$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
npm ci --no-audit --no-fund
New-Item -ItemType Directory out -Force | Out-Null
npm test | Tee-Object out/tests.txt
cargo test --locked --manifest-path src-tauri/Cargo.toml --release
