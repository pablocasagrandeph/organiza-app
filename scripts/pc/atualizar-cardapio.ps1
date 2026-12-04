$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$repo  = 'pablocasagrandeph/organiza-app'
$pasta = Join-Path $env:USERPROFILE 'organiza'
$log   = Join-Path $pasta 'log.txt'
$tmp   = Join-Path $pasta 'pagina.html'
function Log($m) { "$(Get-Date -Format 'yyyy-MM-dd HH:mm')  $m" | Add-Content $log }

try {
    $token = (Get-Content (Join-Path $pasta 'token.txt') -Raw).Trim()
    Invoke-WebRequest -Uri 'https://www.ufrgs.br/prae/cardapio-restaurante-universitario/' -UseBasicParsing -UserAgent 'Mozilla/5.0' -TimeoutSec 90 -OutFile $tmp
    $bytes = [IO.File]::ReadAllBytes($tmp)
    $texto = [Text.Encoding]::UTF8.GetString($bytes)
    if ($bytes.Length -lt 20000 -or $texto -notmatch 'accordion') { throw 'pagina da UFRGS veio incompleta' }

    $h = @{ Authorization = "Bearer $token"; 'User-Agent' = 'organiza-pc'; Accept = 'application/vnd.github+json' }
    $url = "https://api.github.com/repos/$repo/contents/pagina.html"
    $sha = $null
    try { $sha = (Invoke-RestMethod -Uri $url -Headers $h).sha } catch { }

    $cab = [Text.Encoding]::ASCII.GetBytes("blob $($bytes.Length)`0")
    $sha1 = [Security.Cryptography.SHA1]::Create()
    $local = -join ($sha1.ComputeHash([byte[]]($cab + $bytes)) | ForEach-Object { $_.ToString('x2') })
    if ($sha -eq $local) { Log 'sem mudancas'; exit 0 }

    $body = @{ message = 'Pagina do cardapio (enviada pelo PC)'; content = [Convert]::ToBase64String($bytes) }
    if ($sha) { $body.sha = $sha }
    Invoke-RestMethod -Uri $url -Method Put -Headers $h -Body ($body | ConvertTo-Json) -ContentType 'application/json' | Out-Null
    Log 'pagina enviada'
}
catch {
    Log "erro: $($_.Exception.Message)"
    exit 1
}
