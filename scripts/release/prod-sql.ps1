<#
  Runs ONE SQL file against production with psql (the local DB container's client), for the release steps that need
  more than one statement in a transaction: W4 answer keys, the W2 undo file, the W3 rollbacks (docs/RELEASE_RUNBOOK.md).
  `supabase db query -f` cannot do these: it sends a file as one prepared statement.

    powershell -NoExit -File scripts\release\prod-sql.ps1 -File tmp\release\answer-keys.sql
    -Local    run against the LOCAL database instead (to test a file); no address, no confirmation

  The address is pasted with its [YOUR-PASSWORD] placeholder and the password goes into a Windows password box, as in
  wait-and-release.ps1. Both stay in memory; nothing is written or printed. You type "yes" after seeing the file.
#>
param(
  [Parameter(Mandatory = $true)][string]$File,
  [switch]$Local
)
$ErrorActionPreference = 'Continue'
$ProdRef = 'kjcsopsddlbnuzdvewnb'
$Db = 'supabase_db_cybersimfinal-1'
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { $env:PATH = "C:\Program Files\Docker\Docker\resources\bin;$env:PATH" }
$Path = (Resolve-Path $File -ErrorAction Stop).Path
$text = [IO.File]::ReadAllText($Path)
$lines = ($text -split "`n").Count
$first = (($text -split "`n") | Where-Object { $_ -match '^\s*--' } | Select-Object -First 2) -join ' '

if ($Local) { $url = 'postgresql://postgres:postgres@127.0.0.1:5432/postgres'; $target = 'LOCAL database' }
else {
  do {
    $template = (Read-Host 'Session-pooler URI as Supabase shows it, with [YOUR-PASSWORD] left in').Trim()
    $ok = $template -match '^postgres(ql)?://[^:/@]+:\[YOUR-PASSWORD\]@[^@\s]+$' -and $template.Contains($ProdRef)
    if (-not $ok) { Write-Host "Not that. It must contain [YOUR-PASSWORD] and $ProdRef." -ForegroundColor Yellow; continue }
    $cred = $Host.UI.PromptForCredential('CyberSim release', 'Production database password (stays in memory only)', $ProdRef, '')
    if (-not $cred) { $ok = $false; continue }
    $url = $template.Replace('[YOUR-PASSWORD]', [uri]::EscapeDataString($cred.GetNetworkCredential().Password))
    $cred = $null
  } until ($ok)
  $target = "PRODUCTION ($ProdRef)"
}
Write-Host ""
Write-Host "Target : $target" -ForegroundColor Cyan
Write-Host "File   : $Path ($lines lines)" -ForegroundColor Cyan
Write-Host "Header : $first" -ForegroundColor Cyan
if (-not $Local -and (Read-Host 'Type yes to run it') -ne 'yes') { Write-Host 'Not run.' -ForegroundColor Yellow; exit 2 }

$env:PROD_DB_URL = $url
$url = $null
$text | docker exec -i -e PROD_DB_URL $Db sh -c 'set -f; exec psql -X -v ON_ERROR_STOP=1 $PROD_DB_URL'
$code = $LASTEXITCODE
Remove-Item Env:PROD_DB_URL -ErrorAction SilentlyContinue
if ($code -eq 0) { Write-Host "OK: psql exit 0" -ForegroundColor Green } else { Write-Host "FAILED: psql exit $code (with ON_ERROR_STOP the file stopped at the first error)" -ForegroundColor Red }
exit $code
