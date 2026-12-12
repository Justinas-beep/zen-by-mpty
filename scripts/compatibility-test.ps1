param(
    [Parameter(Mandatory = $true)]
    [string]$Config
)

$ErrorActionPreference = 'Stop'

function Invoke-ZenStep {
    param(
        [Parameter(Mandatory = $true)]
        [string[]]$Arguments
    )

    & npm exec -- wp-env "--config=$Config" @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "wp-env failed: $($Arguments -join ' ')"
    }
}

# Map only the archive and its expected file hashes, never a plugin source tree.
$packages = @(Get-ChildItem -LiteralPath build -File -Filter 'zen-by-mpty-*.zip')
if ($packages.Count -ne 1) { throw 'Expected one validated Zen ZIP in build.' }
$zip = $packages[0]
$hash = (Get-FileHash -LiteralPath $zip.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
if ((Get-Content -LiteralPath "$($zip.FullName).sha256" -Raw).Trim() -cne "$hash  $($zip.Name)") {
    throw 'Zen artifact checksum mismatch.'
}
$files = @{}
$root = (Resolve-Path -LiteralPath 'build/zen-by-mpty').Path
foreach ($file in Get-ChildItem -LiteralPath $root -File -Recurse -Force) {
    $name = [IO.Path]::GetRelativePath($root, $file.FullName).Replace('\', '/')
    $files[$name] = (Get-FileHash -LiteralPath $file.FullName).Hash.ToLowerInvariant()
    if ($files[$name] -ne (Get-FileHash -LiteralPath $name).Hash) {
        throw "Production file differs from source: $name"
    }
}
if (!$files.ContainsKey('zen-by-mpty.php')) { throw 'Missing plugin entry point.' }
$mount = New-Item -ItemType Directory -Path 'build/zen-qa' -Force
Copy-Item -LiteralPath $zip.FullName -Destination "$mount/$($zip.Name)"
$files | ConvertTo-Json | Set-Content -LiteralPath "$mount/files.json" -Encoding utf8NoBOM
Write-Host "Zen $($zip.Name) SHA-256 $hash"

try {
    Invoke-ZenStep -Arguments @('start', '--update')
    $smoke = '/var/www/html/zen-tests/smoke.php'
    Invoke-ZenStep -Arguments @('run', 'cli', 'wp', 'eval-file', $smoke, 'absent')
    Invoke-ZenStep -Arguments @('run', 'cli', 'wp', 'plugin', 'install', "/var/www/html/zen-package/$($zip.Name)")
    Invoke-ZenStep -Arguments @('run', 'cli', 'wp', 'eval-file', $smoke, 'activate')
    Invoke-ZenStep -Arguments @('run', 'cli', 'wp', 'eval-file', $smoke, 'settings')
    Invoke-ZenStep -Arguments @('run', 'cli', 'wp', 'plugin', 'deactivate', 'zen-by-mpty')
    Invoke-ZenStep -Arguments @('run', 'cli', 'wp', 'eval-file', $smoke, 'reactivate')
    Invoke-ZenStep -Arguments @('run', 'cli', 'wp', 'eval-file', $smoke, 'persisted')
    Invoke-ZenStep -Arguments @('run', 'cli', 'wp', 'plugin', 'uninstall', 'zen-by-mpty', '--', '--deactivate')
    Invoke-ZenStep -Arguments @('run', 'cli', 'wp', 'eval-file', $smoke, 'removed')
} finally {
    & npm exec -- wp-env "--config=$Config" stop
}
