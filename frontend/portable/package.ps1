# Run from the repository root after following CLIENT.md.
param([switch]$Zip)
$ErrorActionPreference = 'Stop'

$deps = "frontend/portable/runtime/node_modules"
$runtime = "$deps/node-win-x64/bin/node.exe"
$signature = Get-AuthenticodeSignature $runtime
if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch 'CN=OpenJS Foundation,') { throw "Unexpected Node signature" }
if ((& $runtime --version) -ne 'v24.24.0') { throw "Node version does not match bundled notices" }
$version = (Get-Content "version.json" -Raw -Encoding utf8 | ConvertFrom-Json).version
if ($version -notmatch '^v\d+\.\d+\.\d+') { throw "Invalid Olympus version in version.json: $version" }

# Reuse the server identity. Run prepare-server.mjs --initialize only for a new installation.
node "$PSScriptRoot/prepare-server.mjs"
if ($LASTEXITCODE) { throw "Server identity check failed" }
# Vite uses the source and assets in this checkout.
Push-Location "frontend/react"
try {
  node build-web.mjs --portable
  if ($LASTEXITCODE) { throw "Frontend build failed" }
} finally { Pop-Location }

# Assemble in a fresh folder so private settings and certificates cannot enter the ZIP.
$out = "build/portable/$(New-Guid)/Olympus Client"
New-Item -ItemType Directory "$out" -Force | Out-Null
Copy-Item "build/portable/public" "$out/public" -Recurse -Exclude '*.py'
# Four icon URLs in Olympus CSS have no corresponding files in the release.
# Keep the cluster center light so the dark unit count remains readable.
$colors = @{ blue = '#60a5fa'; red = '#f87171'; neutral = '#cbd5e1' }
foreach ($side in $colors.Keys) {
  $icon = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 52 52'><circle cx='26' cy='26' r='23' fill='#f8fafc' stroke='$($colors[$side])' stroke-width='5'/></svg>"
  Set-Content "$out/public/images/markers/cluster-$side.svg" $icon -Encoding ascii
}
Set-Content "$out/public/images/icons/health.svg" "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 6 6'><path fill='white' d='M2 0h2v2h2v2H4v2H2V4H0V2h2z'/></svg>" -Encoding ascii
foreach ($dir in 'runtime','units','public/fonts/files','maps') {
  New-Item -ItemType Directory -Force "$out/$dir" | Out-Null
}
Copy-Item $runtime "$out/runtime/node.exe"
Copy-Item frontend/portable/runtime/NODE-LICENSE.txt "$out/runtime"
Copy-Item LEGAL.txt "$out"
Copy-Item build/client-deps/server-public-key.pem "$out/server-public-key.pem"
Copy-Item frontend/react/src/map/terrain.json "$out/terrain.json"
foreach ($file in 'config.json','server.mjs','olympus-wire.cjs','maps.mjs','StartOlympus.bat','README.txt') {
  Copy-Item "$PSScriptRoot/$file" "$out/$file"
}
$utf8NoBom = [Text.UTF8Encoding]::new($false)
$readmeText = [IO.File]::ReadAllText("$PWD/$out/README.txt", $utf8NoBom).Replace('{{OLYMPUS_VERSION_NUMBER}}', $version)
[IO.File]::WriteAllText("$PWD/$out/README.txt", $readmeText, $utf8NoBom)
# Only the server address can be customized in the player distribution.
if (Test-Path 'build/client-deps/player-server.txt') {
  $defaults = Get-Content "$out/config.json" -Raw | ConvertFrom-Json
  $defaults.server = (Get-Content 'build/client-deps/player-server.txt' -Raw).Trim()
  $json = $defaults | ConvertTo-Json
  [IO.File]::WriteAllText("$PWD/$out/config.json", $json, [Text.UTF8Encoding]::new($false))
}
Copy-Item "databases/units/*database.json" "$out/units"
$font = "$deps/@fontsource-variable/inter"
Copy-Item "$font/LICENSE" "$out/public/fonts/LICENSE.txt"
Copy-Item "$font/files/*-wght-normal.woff2" "$out/public/fonts/files"
(Get-Content "$font/index.css" -Raw).Replace('Inter Variable','Inter') | Set-Content "$out/public/fonts/inter.css" -Encoding utf8
# Publish only the fresh staging files. Never distribute a personal config or server key.
$players = "build/Olympus-Players-$version"
New-Item -ItemType Directory -Force $players | Out-Null
Copy-Item -LiteralPath $out -Destination $players -Recurse -Force
# Preserve the player's server settings and certificates across local builds.
$client = 'build/Olympus Client'
New-Item -ItemType Directory -Force $client | Out-Null
foreach ($item in Get-ChildItem -LiteralPath $out) {
  if ($item.Name -eq 'config.json' -and (Test-Path "$client/config.json")) { continue }
  if ($item.Name -eq 'runtime' -and (Test-Path "$client/runtime/node.exe") -and
      (Get-FileHash "$client/runtime/node.exe").Hash -eq (Get-FileHash $runtime).Hash) { continue }
  Copy-Item -LiteralPath $item.FullName -Destination $client -Recurse -Force
}
if ($Zip) {
  Compress-Archive -LiteralPath $out -DestinationPath "build/Olympus-Client-$version-win-x64-r1.zip" -Force
}
