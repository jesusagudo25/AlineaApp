param([switch]$Unlink)
$ErrorActionPreference = 'Stop'
$previousPhone = $env:ALINEA_ADMIN_PHONE
$previousEmail = $env:ALINEA_ADMIN_EMAIL
$privatePhone = $null
$privateEmail = $null
Push-Location (Split-Path $PSScriptRoot -Parent)
try {
    $privatePhone = Read-Host 'Telefono permitido en formato internacional (entrada oculta)' -AsSecureString
    $env:ALINEA_ADMIN_PHONE = [System.Net.NetworkCredential]::new('', $privatePhone).Password
    $operation = '--unlink-email'
    if (!$Unlink) {
        $privateEmail = Read-Host 'Correo autorizado (entrada oculta)' -AsSecureString
        $env:ALINEA_ADMIN_EMAIL = [System.Net.NetworkCredential]::new('', $privateEmail).Password
        $operation = '--associate-email'
    }
    # The updated API and its additive migration must already be present.
    # Administration never applies migrations as a side effect.
    docker compose exec -T -e ALINEA_ADMIN_PHONE -e ALINEA_ADMIN_EMAIL -e Database__ApplyMigrationsOnStartup=false api dotnet Alinea.Api.dll $operation
    if ($LASTEXITCODE -ne 0) { throw 'Operacion rechazada. Comprueba que el telefono este permitido y habilitado y que el esquema este actualizado.' }
}
finally {
    $env:ALINEA_ADMIN_PHONE = $previousPhone
    $env:ALINEA_ADMIN_EMAIL = $previousEmail
    if ($privatePhone) { $privatePhone.Dispose() }
    if ($privateEmail) { $privateEmail.Dispose() }
    Pop-Location
}
