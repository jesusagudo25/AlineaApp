param([Parameter(Mandatory=$true)][string]$VerifiedBackup)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Security
$taskRoot=Split-Path $PSScriptRoot -Parent
$taskArchive=[IO.Path]::GetFullPath($VerifiedBackup)
if(!(Test-Path -LiteralPath $taskArchive)){throw 'Falta respaldo cifrado verificado.'}
$taskVerified=[Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($taskArchive),$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)
try {
    $taskPrevious=[Text.Encoding]::UTF8.GetString($taskVerified) | ConvertFrom-Json
    if($taskPrevious.Format -ne 'Alinea-02F1-DPAPI-v1' -or !$taskPrevious.Dump -or !$taskPrevious.Keys){throw 'Respaldo incompatible.'}
    $taskDir=Join-Path $taskRoot '.local/security'
    New-Item -ItemType Directory -Path $taskDir -Force | Out-Null
    $taskAcl=New-Object Security.AccessControl.DirectorySecurity
    $taskSid=[Security.Principal.WindowsIdentity]::GetCurrent().User
    $taskAcl.SetOwner($taskSid);$taskAcl.SetAccessRuleProtection($true,$false)
    $taskAcl.AddAccessRule((New-Object Security.AccessControl.FileSystemAccessRule($taskSid,'FullControl','ContainerInherit,ObjectInherit','None','Allow')))
    Set-Acl -LiteralPath $taskDir -AclObject $taskAcl
    $taskSecrets=@{}
    foreach($taskName in @('POSTGRES_PASSWORD','OTP_KEY','DEV_SMS_INBOX_KEY','DEV_EMAIL_INBOX_KEY')){
        $taskBytes=New-Object byte[] 32;$taskRng=[Security.Cryptography.RandomNumberGenerator]::Create()
        try {$taskRng.GetBytes($taskBytes)} finally {$taskRng.Dispose()}
        $taskSecrets[$taskName]=[BitConverter]::ToString($taskBytes).Replace('-','')
    }
    $taskPlan=@{Format='Alinea-rotation-prepared-v1';Applied=$false;CreatedAt=[DateTime]::UtcNow.ToString('o');BackupSha256=(Get-FileHash -LiteralPath $taskArchive -Algorithm SHA256).Hash;Values=$taskSecrets;Requires='Fresh verified backup; coordinated database password and .env update; revoke sessions and outstanding OTP; preserve users/finance and Data Protection keys unless exposed.'}
    $taskPlain=[Text.Encoding]::UTF8.GetBytes(($taskPlan | ConvertTo-Json -Compress -Depth 5))
    $taskPath=Join-Path $taskDir ('rotation-'+(Get-Date -Format 'yyyyMMddHHmmss')+'.dpapi')
    [IO.File]::WriteAllBytes($taskPath,[Security.Cryptography.ProtectedData]::Protect($taskPlain,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser))
    [Array]::Clear($taskPlain,0,$taskPlain.Length)
    Write-Output 'Rotacion preparada y cifrada en .local/security/. No aplicada; base, sesiones, .env y claves Data Protection conservados.'
} finally {[Array]::Clear($taskVerified,0,$taskVerified.Length);$taskPrevious=$null;$taskSecrets=$null}
