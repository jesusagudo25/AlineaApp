param(
    [string]$Runtime = '.local/phase032a/runtime/pgsql',
    [int]$Port = 55432
)
$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
Set-Location -LiteralPath $root
$runtimePath = [IO.Path]::GetFullPath((Join-Path $root $Runtime))
if (-not $runtimePath.StartsWith($root + '\.local\', [StringComparison]::OrdinalIgnoreCase)) { throw 'Runtime must be inside project .local.' }
$pgBin = Join-Path $runtimePath 'bin'
if (-not (Test-Path -LiteralPath (Join-Path $pgBin 'initdb.exe'))) { throw 'Extract official PostgreSQL 18 Windows binaries under .local first. See diagnostic report.' }
$listener = New-Object Net.Sockets.TcpListener([Net.IPAddress]::Loopback, $Port)
try { $listener.Start() } finally { $listener.Stop() }
$run = Join-Path $root ('.local/phase032a/runs/' + [Guid]::NewGuid().ToString('N'))
$evidence = Join-Path $root 'docs/evidence/phase032a'
[IO.Directory]::CreateDirectory($run) | Out-Null
[IO.Directory]::CreateDirectory($evidence) | Out-Null
$data = Join-Path $run 'data'
$passwordFile = Join-Path $run 'password.txt'
$rng = [Security.Cryptography.RandomNumberGenerator]::Create()
$bytes = New-Object byte[] 32
$rng.GetBytes($bytes); $rng.Dispose()
$testPassword = [BitConverter]::ToString($bytes).Replace('-', '')
[IO.File]::WriteAllText($passwordFile, $testPassword)
$variables = @('PGPASSWORD','ALINEA_TEST_CONNECTION','Auth__DataProtectionPath','ALINEA_DIAGNOSTIC_EVIDENCE')
$previous = @{}
foreach ($name in $variables) { $previous[$name] = [Environment]::GetEnvironmentVariable($name, 'Process') }
$started = $false
$testExit = 1
try {
    & (Join-Path $pgBin 'initdb.exe') -D $data -U alinea032a -A scram-sha-256 --pwfile=$passwordFile --encoding=UTF8 --locale=C > (Join-Path $run 'initdb.log') 2>&1
    if ($LASTEXITCODE -ne 0) { throw 'Isolated initdb failed; inspect ignored run log.' }
    & (Join-Path $pgBin 'pg_ctl.exe') -D $data -l (Join-Path $run 'postgres.log') -o "-h 127.0.0.1 -p $Port" -w start
    if ($LASTEXITCODE -ne 0) { throw 'Isolated PostgreSQL startup failed.' }
    $started = $true
    $env:PGPASSWORD = $testPassword
    & (Join-Path $pgBin 'createdb.exe') -h 127.0.0.1 -p $Port -U alinea032a alinea032a_diagnostic
    if ($LASTEXITCODE -ne 0) { throw 'New synthetic database creation failed.' }
    $env:ALINEA_TEST_CONNECTION = "Host=127.0.0.1;Port=$Port;Database=alinea032a_diagnostic;Username=alinea032a;Password=$testPassword;SSL Mode=Disable"
    $env:Auth__DataProtectionPath = Join-Path $run 'test-keys'
    $env:ALINEA_DIAGNOSTIC_EVIDENCE = Join-Path $evidence 'scenario.json'
    $selection = 'FullyQualifiedName~FinancialIntegrityDiagnosticTests|FullyQualifiedName~PlanningTests|FullyQualifiedName~TransactionTests'
    & dotnet test tests/Alinea.Api.Tests --no-restore --filter $selection --logger 'console;verbosity=minimal' --logger trx --results-directory (Join-Path $run 'TestResults') 2>&1 | Tee-Object -FilePath (Join-Path $evidence 'backend-tests.txt')
    $testExit = $LASTEXITCODE
    if ($testExit -ne 0) { throw 'Financial diagnostic tests failed; see evidence.' }
}
finally {
    $stopExit = $null
    if ($started) {
        & (Join-Path $pgBin 'pg_ctl.exe') -D $data -m fast -w stop
        $stopExit = $LASTEXITCODE
    }
    foreach ($name in $variables) { [Environment]::SetEnvironmentVariable($name, $previous[$name], 'Process') }
    [ordered]@{
        syntheticOnly = $true; isolatedCluster = $true; dockerStarted = $false; port = $Port
        runDirectory = $run.Substring($root.Length + 1); testExit = $testExit; postgresStopExit = $stopExit
        sdk = (& dotnet --version); postgres = (& (Join-Path $pgBin 'postgres.exe') --version)
    } | ConvertTo-Json | Set-Content -Encoding UTF8 (Join-Path $evidence 'environment.json')
    if ($started -and $stopExit -ne 0) { throw 'Isolated PostgreSQL stop failed; inspect recorded run directory.' }
}
