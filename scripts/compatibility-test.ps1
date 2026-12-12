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

try {
    Invoke-ZenStep -Arguments @('start', '--update')
    # Mount only via mappings. Require a real activation, then boot a fresh request.
    $smoke = '/var/www/html/wp-content/plugins/zen-by-mpty/tests/integration/smoke.php'
    Invoke-ZenStep -Arguments @('run', 'cli', 'wp', 'eval-file', $smoke, 'activate')
    Invoke-ZenStep -Arguments @('run', 'cli', 'wp', 'eval-file', $smoke)
} finally {
    & npm exec -- wp-env "--config=$Config" stop
}
