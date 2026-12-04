$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$pasta  = Join-Path $env:USERPROFILE 'organiza'
$script = Join-Path $pasta 'atualizar-cardapio.ps1'
$log    = Join-Path $pasta 'log.txt'

New-Item -ItemType Directory -Force $pasta | Out-Null
Invoke-WebRequest 'https://raw.githubusercontent.com/pablocasagrandeph/organiza-app/main/scripts/pc/atualizar-cardapio.ps1' -UseBasicParsing -OutFile $script
Write-Host '1/3 Script baixado.' -ForegroundColor Green

$seg = Read-Host 'Cole a chave do GitHub (github_pat_...) e aperte Enter' -AsSecureString
$tok = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($seg))
if (-not $tok.Trim().StartsWith('github_pat_')) { Write-Host 'Isso nao parece a chave (deveria comecar com github_pat_). Rode de novo.' -ForegroundColor Red; return }
Set-Content (Join-Path $pasta 'token.txt') $tok.Trim()
Write-Host '2/3 Chave salva. Testando...' -ForegroundColor Green

& powershell.exe -NoProfile -ExecutionPolicy Bypass -File $script
Write-Host ('Resultado: ' + (Get-Content $log -Tail 1))

$acao   = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$script`""
$login  = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
$login.Delay = 'PT2M'
$diario = New-ScheduledTaskTrigger -Daily -At 9am
$config = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
try {
    Register-ScheduledTask -TaskName 'Organiza - cardapio do RU' -Action $acao -Trigger $login, $diario -Settings $config -Force | Out-Null
    Write-Host '3/3 Agendado: ao ligar o PC e todo dia as 9h. Pronto!' -ForegroundColor Green
}
catch {
    Write-Host '3/3 Nao consegui agendar sem permissao de administrador.' -ForegroundColor Yellow
    Write-Host 'Abra o PowerShell como administrador e rode a mesma linha de novo.' -ForegroundColor Yellow
}
