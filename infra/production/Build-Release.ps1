param([string]$Version, [string]$Builder='alinea-prod-builder')
$ErrorActionPreference='Stop'
$taskRoot=(Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
Push-Location $taskRoot
try {
    $taskBuilders=@(& docker buildx ls --format '{{.Name}}')
    if($taskBuilders -notcontains $Builder){
        & docker buildx create --name $Builder --driver docker-container
        if($LASTEXITCODE -ne 0){throw 'Cannot prepare isolated Buildx builder'}
    }
    $taskSources=@(& rg --files backend frontend infra/production infra/docker/api.Dockerfile global.json .dockerignore .gitattributes | Where-Object { $_ -notmatch '(node_modules|[/\\](bin|obj|dist|secrets)[/\\])' } | Sort-Object)
    if($LASTEXITCODE -ne 0){throw 'Cannot enumerate release sources'}
    $taskManifest=($taskSources | ForEach-Object { ((Get-FileHash -Algorithm SHA256 -LiteralPath $_).Hash.ToLower()+'  '+$_.Replace('\','/')) }) -join "`n"
    $taskHasher=[Security.Cryptography.SHA256]::Create()
    $taskSourceHash=([BitConverter]::ToString($taskHasher.ComputeHash([Text.Encoding]::UTF8.GetBytes($taskManifest)))).Replace('-','').ToLower()
    if(-not $Version){$Version='02f2-'+$taskSourceHash.Substring(0,12)}
    if($Version -notmatch '^[a-z0-9][a-z0-9.-]{0,63}$'){throw 'Invalid image version'}
    $taskRelease=Join-Path $taskRoot ('artifacts/'+$Version)
    if(Test-Path -LiteralPath $taskRelease){throw 'Release directory exists; preserve it or choose a new version'}
    $taskApp=Join-Path $taskRelease 'apps/alinea'
    New-Item -ItemType Directory -Force -Path (Join-Path $taskApp 'scripts'),(Join-Path $taskRelease 'images'),(Join-Path $taskRelease 'docs/alinea') | Out-Null
    Copy-Item infra/production/compose.prod.yml $taskApp
    Copy-Item infra/production/production.env.example (Join-Path $taskApp '.env.example')
    Copy-Item infra/production/scripts/*.sh (Join-Path $taskApp 'scripts')
    Copy-Item infra/production/alinea-backup.service,infra/production/alinea-backup.timer (Join-Path $taskApp 'scripts')
    foreach($taskScript in Get-ChildItem (Join-Path $taskApp 'scripts') -Filter '*.sh'){
        $taskContent=[IO.File]::ReadAllText($taskScript.FullName).Replace("`r`n","`n")
        [IO.File]::WriteAllText($taskScript.FullName,$taskContent,[Text.UTF8Encoding]::new($false))
    }
    # Only public image URLs may cross from the local configuration to the package.
    if(Test-Path .env){
        $taskExample=[IO.File]::ReadAllText((Join-Path $taskApp '.env.example'))
        foreach($taskLine in [IO.File]::ReadAllLines((Join-Path $taskRoot '.env'))){
            if($taskLine -match '^(BREVO_EMAIL_LOGO_URL|BREVO_EMAIL_SECURITY_ILLUSTRATION_URL)=(.*)$'){
                $taskName=$Matches[1]; $taskValue=$Matches[2].Trim("'",'"')
                if($taskValue -and (-not $taskValue.StartsWith('https://') -or $taskValue.Contains("`n"))){throw 'Public image URL must be HTTPS'}
                $taskExample=[regex]::Replace($taskExample,('(?m)^'+$taskName+'=.*$'),[System.Text.RegularExpressions.MatchEvaluator]{param($m) $taskName+'='+$taskValue})
            }
        }
        [IO.File]::WriteAllText((Join-Path $taskApp '.env.example'),$taskExample,[Text.UTF8Encoding]::new($false))
    }
    [IO.File]::WriteAllText((Join-Path $taskRelease 'SOURCE-SHA256SUMS'),$taskManifest+"`n",[Text.UTF8Encoding]::new($false))
    $taskImages=@(
        @{Name='alinea-api'; File='infra/docker/api.Dockerfile'},
        @{Name='alinea-frontend'; File='infra/production/frontend.Dockerfile'},
        @{Name='alinea-postgres'; File='infra/production/postgres.Dockerfile'}
    )
    foreach($taskImage in $taskImages){
        $taskTag=$taskImage.Name+':'+$Version
        $taskOutput=Join-Path $taskRelease ('images/'+$taskImage.Name+'.tar')
        & docker buildx build --builder $Builder --platform linux/arm64 --provenance=false --sbom=false --build-arg SOURCE_DATE_EPOCH=1795978800 -f $taskImage.File -t $taskTag --output "type=docker,dest=$taskOutput" .
        if($LASTEXITCODE -ne 0){throw ('ARM64 build failed: '+$taskImage.Name)}
    }
    $taskImageEnv="API_IMAGE=alinea-api:$Version`nFRONTEND_IMAGE=alinea-frontend:$Version`nPOSTGRES_IMAGE=alinea-postgres:$Version`n"
    [IO.File]::WriteAllText((Join-Path $taskRelease 'images.env'),$taskImageEnv,[Text.UTF8Encoding]::new($false))
    if(Test-Path docs/02F.2-INSTALACION.md){Copy-Item docs/02F.2-INSTALACION.md (Join-Path $taskRelease 'docs/alinea')}
    $taskSums=(Get-ChildItem -LiteralPath $taskRelease -Recurse -File | Sort-Object FullName | ForEach-Object { (Get-FileHash -Algorithm SHA256 -LiteralPath $_.FullName).Hash.ToLower()+'  '+$_.FullName.Substring($taskRelease.Length+1).Replace('\','/') }) -join "`n"
    [IO.File]::WriteAllText((Join-Path $taskRelease 'SHA256SUMS'),$taskSums+"`n",[Text.UTF8Encoding]::new($false))
    & tar -czf ($taskRelease+'.tar.gz') -C $taskRelease .
    if($LASTEXITCODE -ne 0){throw 'Package creation failed'}
    $taskPackageHash=(Get-FileHash -Algorithm SHA256 -LiteralPath ($taskRelease+'.tar.gz')).Hash.ToLower()
    [IO.File]::WriteAllText(($taskRelease+'.tar.gz.sha256'),$taskPackageHash+'  '+$Version+".tar.gz`n",[Text.UTF8Encoding]::new($false))
    Write-Output ('ARM64 package prepared: '+$taskRelease+'.tar.gz')
} finally {Pop-Location}
