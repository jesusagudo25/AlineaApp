param([string]$SenderName='alinea.')
$ErrorActionPreference='Stop'
$taskEnvPath=Join-Path (Split-Path $PSScriptRoot -Parent) '.env'
if(!(Test-Path -LiteralPath $taskEnvPath)){throw 'Falta .env local.'}
if(!$SenderName -or $SenderName.Length -gt 100 -or $SenderName -match '[\r\n\x00-\x1f]'){throw 'Nombre de remitente no valido.'}
$taskKey=$null; $taskSender=$null
try {
    $taskKey=Read-Host 'API key transaccional Brevo (entrada oculta; no SMTP key)' -AsSecureString
    $taskSender=Read-Host 'Correo remitente ya verificado en Brevo (entrada oculta)' -AsSecureString
    $taskKeyText=[Net.NetworkCredential]::new('', $taskKey).Password
    $taskSenderText=[Net.NetworkCredential]::new('', $taskSender).Password
    if(!$taskKeyText -or $taskKeyText.Length -gt 1024 -or $taskKeyText -match '[^\x21-\x7e]'){throw 'API key no valida; valor omitido.'}
    try {$taskAddress=[Net.Mail.MailAddress]::new($taskSenderText)} catch {throw 'Remitente no valido; valor omitido.'}
    if($taskAddress.Address -ne $taskSenderText -or $taskSenderText -match '[\r\n]'){throw 'Remitente no valido; valor omitido.'}
    $taskContent=[IO.File]::ReadAllText($taskEnvPath)
    $taskValues=@{BREVO_EMAIL_API_KEY=$taskKeyText;BREVO_EMAIL_SENDER=$taskSenderText;BREVO_EMAIL_SENDER_NAME=$SenderName;BREVO_EMAIL_SENDING_ENABLED='false'}
    foreach($taskName in $taskValues.Keys){$taskValue=$taskValues[$taskName];$taskPattern='(?m)^'+[Regex]::Escape($taskName)+'=.*$';if([Regex]::IsMatch($taskContent,$taskPattern)){$taskContent=[Regex]::Replace($taskContent,$taskPattern,[Text.RegularExpressions.MatchEvaluator]{param($m) $taskName+'='+$taskValue})}else{$taskContent+="`n$taskName=$taskValue`n"}}
    [IO.File]::WriteAllText($taskEnvPath,$taskContent,[Text.UTF8Encoding]::new($false))
    Write-Output 'Configuracion privada guardada. Proveedor actual conservado; envios Brevo bloqueados. No se envio correo ni se reinicio Docker.'
} finally {if($taskKey){$taskKey.Dispose()};if($taskSender){$taskSender.Dispose()};$taskKeyText=$null;$taskSenderText=$null;$taskContent=$null}
