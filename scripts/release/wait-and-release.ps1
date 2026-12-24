<#
  Waits for a complete new Unity WebGL build, runs every local release check on it, then the read-only production
  checks R1-R4 and the W1 backup (docs/RELEASE_RUNBOOK.md), and STOPS. It holds no command that changes production:
  W2 and later are run step by step from the runbook after Adil says go (decision of 2026-12-19).

    powershell -NoExit -File scripts\release\wait-and-release.ps1
    -Since '2026-12-18'  accept a build newer than this (default: now)
    -Rehearse            no waiting, no local checks, no CLI calls to production: runs the DB checks and the backup
                         against the LOCAL database, to test this script
    -ProdOnly            the local gates were run separately: asks for the address, then only R1-R4, W1 and the undo
                         file; writes tmp/release/<run>/PROD-CHECKS.md instead of docs/release/RELEASE-REPORT.md

  The production DB address is pasted with its [YOUR-PASSWORD] placeholder; the password goes into a Windows password
  box. Both stay in memory and are never written or printed.
#>
param(
  [datetime]$Since = (Get-Date),
  [string]$BuildDir = 'C:\Users\Adil\.gemini\antigravity\scratch\MRBLACKCYBERSIM\Builds\WebGL',
  [int]$PollSeconds = 120,
  [switch]$Rehearse,
  [switch]$ProdOnly,                 # local gates already run by Claude: no build wait, no local checks; R1-R4 + W1 only
  [string]$RehearseDb = 'postgres'   # local database to rehearse against
)
$ErrorActionPreference = 'Continue'   # native stderr must not throw; every exit code is checked
$ProdRef = 'kjcsopsddlbnuzdvewnb'
$Db = 'supabase_db_cybersimfinal-1'
$ScratchDb = 'release_restore_check'
$Root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
Set-Location $Root
$Stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$Out = Join-Path $Root "tmp\release\$Stamp"
New-Item -ItemType Directory -Force $Out | Out-Null
$ReportPath = if ($Rehearse) { Join-Path $Out 'REHEARSAL-REPORT.md' } elseif ($ProdOnly) { Join-Path $Out 'PROD-CHECKS.md' } else { Join-Path $Root 'docs\release\RELEASE-REPORT.md' }
New-Item -ItemType Directory -Force (Split-Path $ReportPath) | Out-Null
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { $env:PATH = "C:\Program Files\Docker\Docker\resources\bin;$env:PATH" }
$Bash = 'C:\Program Files\Git\bin\bash.exe'
$script:Rows = New-Object System.Collections.ArrayList

function Write-Report([string]$Verdict) {
  $lines = @("# Release report", "", "Run $Stamp. **$Verdict**", "", "| Check | Result | Detail |", "|---|---|---|") + $script:Rows +
    @("", "Logs: ``tmp/release/$Stamp/``. Production writes made by this script: none (it has no write step).")
  [IO.File]::WriteAllLines($ReportPath, [string[]]$lines)
}
function Add-Row([string]$Name, [string]$Result, [string]$Detail = '') {
  [void]$script:Rows.Add("| $Name | $Result | $($Detail -replace '\|','/' -replace '\r?\n',' ') |")
  $color = switch ($Result) { 'PASS' { 'Green' } 'STOP' { 'Red' } default { 'Yellow' } }
  Write-Host ("[{0:HH:mm:ss}] {1,-5} {2}  {3}" -f (Get-Date), $Result, $Name, $Detail) -ForegroundColor $color
}
function Stop-Release([string]$Name, [string]$Why) {
  Add-Row $Name 'STOP' $Why
  Write-Report "STOPPED at: $Name. Nothing in production was changed; the old site is still live."
  Remove-Item Env:PROD_DB_URL -ErrorAction SilentlyContinue
  [console]::beep(400, 900)
  Write-Host "Report: $ReportPath" -ForegroundColor Red
  exit 1
}
# Runs a command line through cmd (keeps stdout and stderr in one log, real exit code).
function Invoke-Logged([string]$Log, [string]$Command) {
  cmd /d /c "$Command > ""$Out\$Log"" 2>&1"
  return $LASTEXITCODE
}
function Invoke-Check([string]$Name, [string]$Log, [string]$Command, [string]$Pattern = '') {
  $code = Invoke-Logged $Log $Command
  $hit = if ($Pattern) { (Select-String -Path "$Out\$Log" -Pattern $Pattern | Select-Object -Last 1).Line } else { '' }
  $hit = "$hit" -replace "$([char]27)\[[0-9;]*m", ''
  if ($code -ne 0) { Stop-Release $Name "exit $code, see $Log. $hit" }
  Add-Row $Name 'PASS' $hit.Trim()
}
# Read-only psql on the target database. The URI travels as an environment variable and the SQL on stdin: Windows
# PowerShell strips the double quotes of native arguments, which turned a broken query into an empty answer.
function Invoke-Sql([string]$Sql) {
  $o = "set default_transaction_read_only=on;`n$Sql;" | docker exec -i -e PROD_DB_URL $Db sh -c 'set -f; exec psql -X -q -At -v ON_ERROR_STOP=1 $PROD_DB_URL'
  if ($LASTEXITCODE -ne 0) { Stop-Release 'DB query' 'psql failed (message above)' }
  return @($o)
}
$CountsSql = "select string_agg(format('select %L, count(*) from %I.%I', schemaname||'.'||tablename, schemaname, tablename), ' union all ' order by schemaname, tablename) from pg_tables where schemaname in ('public','supabase_migrations') or (schemaname='auth' and tablename in ('users','identities'))"
# Case D accepted on 2026-12-21 by Adil: production's history holds exactly these 7 dashboard versions (R2a, run
# 20261221-182406) and its schema equals 0005. Any other history, or any schema difference, still stops.
$AcceptedHistory = '20260701062021,20260701062536,20260702094715,20260702181539,20260702182000,20260702182033,20261129124421'

# ---- 1. wait for a complete, stable, new build ----
function Get-BuildState {
  $parts = foreach ($p in '*.loader.js', '*.data*', '*.wasm*', '*.framework*') {
    $f = Get-ChildItem (Join-Path $BuildDir 'Build') -Filter $p -File -ErrorAction SilentlyContinue | Sort-Object LastWriteTime | Select-Object -Last 1
    if (-not $f -or $f.Length -eq 0 -or $f.LastWriteTime -le $Since) { return $null }
    "$($f.Name):$($f.Length):$($f.LastWriteTime.Ticks)"
  }
  return ($parts -join '|')
}

function ConvertFrom-Secret([Security.SecureString]$Value) {
  $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Value)
  try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
}

if (-not $Rehearse) {
  # Asked first so nobody has to wait for it. It stays a SecureString, out of the environment that the tests and the
  # build inherit, until the production checks start.
  [console]::beep(900, 400)
  # The address is pasted with Supabase's [YOUR-PASSWORD] placeholder (not secret); the password goes into a Windows
  # password box and is percent-encoded here, so special characters need no care. A read-only select 1 proves it now.
  do {
    $template = (Read-Host 'Session-pooler URI as Supabase shows it, with [YOUR-PASSWORD] left in').Trim()
    $ok = $template -match '^postgres(ql)?://[^:/@]+:\[YOUR-PASSWORD\]@[^@\s]+$' -and $template.Contains($ProdRef)
    if (-not $ok) { Write-Host "Not that. Copy it from Connect > Session pooler without filling in the password; it must contain [YOUR-PASSWORD] and $ProdRef." -ForegroundColor Yellow; continue }
    $cred = $Host.UI.PromptForCredential('CyberSim release', 'Production database password (stays in memory only)', $ProdRef, '')
    if (-not $cred) { $ok = $false; Write-Host 'No password given.' -ForegroundColor Yellow; continue }
    $sec = ConvertTo-SecureString -AsPlainText -Force ($template.Replace('[YOUR-PASSWORD]', [uri]::EscapeDataString($cred.GetNetworkCredential().Password)))
    $cred = $null
    $env:PROD_DB_URL = ConvertFrom-Secret $sec
    $probe = "set default_transaction_read_only=on; select 1;" | docker exec -i -e PROD_DB_URL $Db sh -c 'set -f; exec psql -X -q -At -v ON_ERROR_STOP=1 $PROD_DB_URL' 2>&1
    Remove-Item Env:PROD_DB_URL
    $ok = "$probe".Trim() -eq '1'
    if (-not $ok) { Write-Host "Could not connect (read-only test): $($probe -join ' ')" -ForegroundColor Yellow }
  } until ($ok)
  Write-Host 'Accepted. Keep this window open; the local checks take about 7 minutes.' -ForegroundColor Green
}
if (-not $Rehearse -and -not $ProdOnly) {
  Write-Host "Waiting for a Unity build newer than $Since in $BuildDir (every $PollSeconds s)." -ForegroundColor Cyan
  $last = $null
  while ($true) {
    $now = Get-BuildState
    if ($now -and $now -eq $last) { break }
    Write-Host ("[{0:HH:mm:ss}] {1}" -f (Get-Date), $(if ($now) { 'build found, checking that it is finished' } else { 'waiting' }))
    $last = $now
    Start-Sleep -Seconds $PollSeconds
  }
  Add-Row 'Unity build' 'PASS' $now

  # The build must be newer than the Unity commit the gates check (a build made before it lacks its fixes).
  $unityRoot = (Resolve-Path (Join-Path $BuildDir '..\..')).Path
  $unityHead = (git -C $unityRoot log -1 --format='%h %cI').Trim() -split ' '
  $built = (Get-ChildItem (Join-Path $BuildDir 'Build') -File | Sort-Object LastWriteTime | Select-Object -First 1).LastWriteTime
  if ($built -le [datetime]$unityHead[1]) { Stop-Release 'Unity build time' "oldest build file $($built.ToString('s')) is not after Unity $($unityHead[0]) ($($unityHead[1]))" }
  $dirty = @(git -C $unityRoot status --porcelain)
  Add-Row 'Unity build time' 'PASS' "built from $($built.ToString('s')), after Unity $($unityHead[0]) ($($unityHead[1])); Unity working tree: $(if ($dirty.Count) { "$($dirty.Count) uncommitted change(s)" } else { 'clean' })"

  # ---- 2. copy it and run the local gates; one heavy step at a time (the UI runs are load-sensitive) ----
  robocopy $BuildDir (Join-Path $Root 'public\level2') /E /XF *.meta harness.html sample-pack.json /NFL /NDL /NJH /NJS /NP | Out-Null
  if ($LASTEXITCODE -ge 8) { Stop-Release 'Copy build' "robocopy exit $LASTEXITCODE" }
  # Committed (local only) so the gates test, and the fingerprint names, exactly what is released.
  if (git status --porcelain -- public/level2) {
    git add -A -- public/level2
    git commit -q -m "chore(level2): Unity WebGL build of $($built.ToString('yyyy-MM-dd HH:mm')) from Unity $($unityHead[0])" -m 'Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>'
    if ($LASTEXITCODE -ne 0) { Stop-Release 'Commit build' 'git commit of public/level2 failed' }
  }
  Add-Row 'Copy build to public/level2' 'PASS' "commit $((git log -1 --format=%h -- public/level2).Trim())"
  $src = (Get-ChildItem (Join-Path $unityRoot 'Assets') -Recurse -Filter CyberSimPack.cs | Select-Object -First 1 | Get-Content -Raw)
  foreach ($field in 'dayIndex', 'attackCount', 'legitCount') { if ($src -notmatch "\b$field\b") { Stop-Release 'G4 Unity D3' "PackSettings.$field missing" } }
  Add-Row 'G4 Unity D3 settings' 'PASS'
  $env:UNITY_PROJECT_PATH = $unityRoot
  Invoke-Check 'G5 unity gate' 'g5-gate.log' 'npm run bank:unity-gate' 'leaves out'
  Invoke-Check 'G5 bank build' 'g5-build.log' 'npm run bank:build' 'wrote'
  $drift = git status --porcelain -- content/build content/attack-bank/build supabase/functions/_shared
  if ($drift) { Stop-Release 'G5 no diff' ($drift -join ' ') }
  Add-Row 'G5 no diff' 'PASS'
  # G1 first: it fails fastest, and needs a quiet PC (a starved one kills function workers and stalls Unity's loading).
  # A pass is reused only for exactly the same inputs (app, functions, Unity build, the spec itself), else it runs again.
  $marker = Join-Path $Root 'tmp\release\g1-l2-pass.txt'
  $print = & $Bash scripts/release/g1-fingerprint.sh
  if ($LASTEXITCODE -ne 0 -or "$print" -notmatch '^[0-9a-f]{40}$') { Stop-Release 'G1 Level 2' 'commit the changes first: the run must test what is released' }
  $past = if (Test-Path $marker) { (Get-Content $marker -TotalCount 1) -split ' ', 2 } else { @('', '') }
  if ($past[0] -eq $print) { Add-Row 'G1 Level 2 (General, IT, 2 days)' 'PASS' "same inputs as the run that passed: $($past[1])" }
  else {
    node scripts/release/pc-load.mjs wait 45 45
    if ($LASTEXITCODE -ne 0) { Stop-Release 'G1 Level 2' 'the PC stayed busy for 45 minutes; close other heavy programs and start again' }
    $sampler = Start-Process node -PassThru -WindowStyle Hidden -ArgumentList 'scripts/release/pc-load.mjs', 'log', """$Out\g1-load.csv"""
    $code = Invoke-Logged 'g1-l2.log' """$Bash"" scripts/release/run-g1.sh l2"
    Stop-Process -Id $sampler.Id -Confirm:$false
    $load = @(Import-Csv "$Out\g1-load.csv" -Header t, cpu, free)
    $loadText = "CPU avg $([math]::Round(($load | Measure-Object cpu -Average).Average))%, lowest free memory $(($load | Measure-Object free -Minimum).Minimum) MB"
    if ($code -ne 0) { Stop-Release 'G1 Level 2 (General, IT, 2 days)' "exit $code, see g1-l2.log. $loadText" }
    if (-not (Select-String -Path "$Out\g1-l2.log" -Pattern '2 passed' -Quiet)) { Stop-Release 'G1 Level 2' 'not both roles passed, or tests were skipped' }
    Add-Row 'G1 Level 2 (General, IT, 2 days)' 'PASS' "2 passed. $loadText"
    Set-Content $marker "$print run $Stamp, $loadText"
  }
  Invoke-Check 'G7 answer keys' 'g7.log' 'npx tsx scripts/bank/answer-keys-sql.ts tmp/release/answer-keys.sql' 'rows'
  Invoke-Check 'G6 lint + tsc' 'g6-static.log' """$Bash"" scripts/release/static-checks.sh" 'problems'
  Invoke-Check 'G6 npm test' 'g6-test.log' 'npm test' 'Tests  '
  $env:VITE_LEVEL1_V2 = 'true'; $env:VITE_LEVEL2_SERVER_SHIFTS = 'true'
  Invoke-Check 'G6 build (release flags)' 'g6-build.log' 'npm run build' 'built in'
  Remove-Item Env:VITE_LEVEL1_V2, Env:VITE_LEVEL2_SERVER_SHIFTS
}

# ---- 3. production, read-only ----
if ($Rehearse) { $env:PROD_DB_URL = 'postgresql://postgres:postgres@127.0.0.1:5432/' + $RehearseDb }
else {
  Write-Report 'Local checks passed; running the read-only production checks'
  $env:PROD_DB_URL = ConvertFrom-Secret $sec
  Invoke-Check 'R1 functions list' 'r1-functions.txt' "npx supabase functions list --remote=$ProdRef"
  Invoke-Check 'R2a migration list' 'r2a-migrations.txt' "npx supabase migration list --remote=$ProdRef"
  Invoke-Check 'R4 secrets (names)' 'r4-secrets.txt' "npx supabase secrets list --remote=$ProdRef"
}

$hasTable = (Invoke-Sql "select case when to_regclass('supabase_migrations.schema_migrations') is null then 'absent' else 'present' end") -join ''
if ($hasTable -notin 'absent', 'present') { Stop-Release 'R2b migration history' "unexpected answer: '$hasTable'" }
$versions = @()
if ($hasTable -eq 'present') {
  $n = (Invoke-Sql 'select count(*) from supabase_migrations.schema_migrations') -join ''
  $versions = @(Invoke-Sql 'select version from supabase_migrations.schema_migrations order by version' | Where-Object { $_ })
  if ("$($versions.Count)" -ne $n) { Stop-Release 'R2b migration history' "read $($versions.Count) versions, the table has '$n'" }
}
$history = if ($versions.Count) { $versions -join ',' } else { "$hasTable, no versions" }

$filter = "grep -v '^--' | grep -v '^SET ' | grep -Ev '^\\(un)?restrict ' | grep -v '^SELECT pg_catalog.set_config' | sed '/^`$/d'"
$env:REL_SH = "set -o pipefail; pg_dump ""`$PROD_DB_URL"" --schema-only --no-owner --schema=public --schema=private | $filter"
cmd /d /c "docker exec -e PROD_DB_URL -e REL_SH $Db bash -c ""eval \""`$REL_SH\"""" > ""$Out\schema-now.sql"" 2> ""$Out\schema-now.err"""
if ($LASTEXITCODE -ne 0) { Stop-Release 'R2c schema dump' 'pg_dump failed, see schema-now.err' }
Invoke-Sql "select tgname || ' ' || pg_get_triggerdef(oid) from pg_trigger where tgrelid='auth.users'::regclass and not tgisinternal order by 1" | Set-Content "$Out\auth-triggers.txt"
if (-not (Test-Path "$Out\auth-triggers.txt") -or (Get-Item "$Out\schema-now.sql").Length -lt 5000) { Stop-Release 'R2c/R3 schema' 'empty schema dump or no auth.users trigger' }
$ref = Join-Path $Root 'tmp\rehearsal\A-0005.sql'
if (-not (Test-Path $ref)) { Stop-Release 'R2c schema = 0005' 'run scripts/local/rollback-rehearsal.sh first' }
# Statements, not lines: two production functions are the same SQL with other line breaks (docs/ENVIRONMENTS.md drift #7).
function Get-Statements([string[]]$Paths) {
  $text = ($Paths | ForEach-Object { [IO.File]::ReadAllText($_) }) -join "`n"
  return @($text -split ';' | ForEach-Object { ($_ -replace '\s+', ' ').Trim() } | Where-Object { $_ })
}
$want = Get-Statements $ref
$have = Get-Statements "$Out\schema-now.sql", "$Out\auth-triggers.txt"
if ($want.Count -lt 100) { Stop-Release 'R2c schema = 0005' "reference dump has only $($want.Count) statements" }
$diff = @(Compare-Object $want $have -CaseSensitive)
$diff | ForEach-Object { "$($_.SideIndicator) $($_.InputObject)" } | Set-Content "$Out\schema-diff.txt"

# Case A: no history, and public/private schema + auth.users triggers (R3) exactly as after migration 0005.
# Case D (accepted): exactly the 7 known versions, same schema. Both need the schema diff to be 0.
$caseA = ($versions.Count -eq 0) -and ($diff.Count -eq 0)
$caseD = ($versions -join ',') -ceq $AcceptedHistory -and ($diff.Count -eq 0)
$state = "history: $history; schema/trigger statements that differ from 0005: $($diff.Count)"
if (-not ($caseA -or $caseD) -and -not $Rehearse) { Stop-Release 'R2/R3 migration case' "neither case A nor the accepted case D. $state (schema-diff.txt)" }
$case = if ($caseA) { 'case A' } elseif ($caseD) { 'case D (the 7 accepted versions)' } else { 'neither A nor accepted D, a real run stops here' }
Add-Row 'R2/R3 migration case' $(if ($caseA -or $caseD) { 'PASS' } else { 'NOTE' }) "$case. $state"

# ---- 4. W1 backup, proved by restoring it into a throwaway LOCAL database ----
$countQuery = (Invoke-Sql $CountsSql) -join ''
$before = @(Invoke-Sql $countQuery)
if ($before.Count -lt 5) { Stop-Release 'W1 row counts' "only $($before.Count) tables counted" }
$before | Set-Content "$Out\row-counts-before.txt"
$backup = if ($Rehearse) { "rehearsal-LOCAL-$Stamp.sql" } else { "prod-backup-$Stamp.sql" }
cmd /d /c "docker exec -e PROD_DB_URL $Db sh -c ""pg_dump \""`$PROD_DB_URL\"" --schema=public --schema=private --schema=auth --schema=supabase_migrations"" > ""$Out\$backup"" 2> ""$Out\backup.err"""
if ($LASTEXITCODE -ne 0 -or (Get-Item "$Out\$backup").Length -lt 10000) { Stop-Release 'W1 backup' 'pg_dump failed or the file is too small, see backup.err' }
foreach ($t in 'profiles', 'level1_results', 'organizations') { if (-not (Select-String -Path "$Out\$backup" -Pattern "^COPY public\.$t " -Quiet)) { Stop-Release 'W1 backup' "no data for public.$t" } }

$admin = "docker exec $Db psql -X -q -U supabase_admin -d postgres -v ON_ERROR_STOP=1"
$scratch = "docker exec -i $Db psql -X -q -U supabase_admin -d $ScratchDb -v ON_ERROR_STOP=1"
if ((Invoke-Logged 'restore-create.log' "$admin -c ""drop database if exists $ScratchDb"" -c ""create database $ScratchDb""") -ne 0) { Stop-Release 'W1 restore test' 'could not create the local scratch database' }
$prep = 'drop schema public; create schema extensions; create extension if not exists \"uuid-ossp\" with schema extensions; create extension if not exists pgcrypto with schema extensions;'
if ((Invoke-Logged 'restore-prep.log' "$scratch -c ""$prep""") -ne 0) { Stop-Release 'W1 restore test' 'scratch database prep failed, see restore-prep.log' }
$restored = Invoke-Logged 'restore.log' "$scratch < ""$Out\$backup"""
$after = @(); if ($restored -eq 0) { $after = @("$countQuery;" | docker exec -i $Db psql -X -q -At -U supabase_admin -d $ScratchDb) }
$drop = Invoke-Logged 'restore-drop.log' "$admin -c ""drop database if exists $ScratchDb"""
if ($restored -ne 0) { Stop-Release 'W1 restore test' 'the backup did not restore, see restore.log' }
if (Compare-Object $before $after) { Stop-Release 'W1 restore test' 'row counts in the restored copy differ from the source' }
$after | Set-Content "$Out\row-counts-restored.txt"
foreach ($t in 'supabase_migrations.schema_migrations') { if (-not ($before -match "^$([regex]::Escape($t))\|")) { Stop-Release 'W1 row counts' "$t not counted" } }
Add-Row 'W1 backup + restore test' 'PASS' "tmp/release/$Stamp/$backup, $((Get-Item "$Out\$backup").Length) bytes ($([math]::Round((Get-Item "$Out\$backup").Length / 1KB)) KB); $($before.Count) tables, counts equal after restore"
$script:Rows.Add('') | Out-Null; $script:Rows.Add('| Table | Rows in production | Rows in the restored copy |') | Out-Null; $script:Rows.Add('|---|---|---|') | Out-Null
for ($i = 0; $i -lt $before.Count; $i++) { $b = $before[$i] -split '\|'; $a = $after[$i] -split '\|'; [void]$script:Rows.Add("| $($b[0]) | $($b[1]) | $($a[1]) |") }
$script:Rows.Add('') | Out-Null; $script:Rows.Add('| Check | Result | Detail |') | Out-Null; $script:Rows.Add('|---|---|---|') | Out-Null
# Undo for the history repair (W2): the CLI cannot mark versions applied that have no local file, and a repair loses
# their name and statements. So the exact rows are saved now, one line each (base64 of UTF-8 JSON: ASCII-safe on
# Windows PowerShell), into a file that puts them back.
$undo = Join-Path $Out 'undo-history-repair.sql'
$histRows = @(Invoke-Sql "select format('insert into supabase_migrations.schema_migrations select * from json_populate_record(null::supabase_migrations.schema_migrations, convert_from(decode(%L, ''base64''), ''UTF8'')::json);', replace(encode(convert_to(row_to_json(m)::text, 'UTF8'), 'base64'), E'\n', '')) from supabase_migrations.schema_migrations m order by version" | Where-Object { $_ })
if ($histRows.Count -ne $versions.Count) { Stop-Release 'W2 undo file' "saved $($histRows.Count) history rows, expected $($versions.Count)" }
$ours = "'0001','0002','0003','0004','0005'"
@('\set ON_ERROR_STOP on', '-- Undo of the W2 history repair: only valid while the history is exactly 0001-0005 (before W4, or after W4 was undone).',
  'begin;',
  "do `$`$ begin if (select string_agg(version, ',' order by version) from supabase_migrations.schema_migrations) is distinct from '0001,0002,0003,0004,0005' then raise exception 'history is not exactly 0001-0005; nothing changed'; end if; end `$`$;",
  "delete from supabase_migrations.schema_migrations where version in ($ours);") + $histRows +
  @("do `$`$ begin if (select count(*) from supabase_migrations.schema_migrations) <> $($histRows.Count) then raise exception 'row count after undo is wrong; rolled back'; end if; end `$`$;", 'commit;') |
  Set-Content -Encoding ascii $undo
Add-Row 'W2 undo file' 'PASS' "tmp/release/$Stamp/undo-history-repair.sql puts back the $($histRows.Count) history rows exactly"
Remove-Item Env:PROD_DB_URL

# ---- 5. stop before any write ----
$r5 = Join-Path $Root 'tmp\release\r5-result.txt'
if (Test-Path $r5) { Add-Row 'R5 client-IP header' 'PASS' ((Get-Content $r5 -TotalCount 1)) } else { Add-Row 'R5 client-IP header' 'OPEN' 'do it together before W2 (needs two networks)' }
if (Test-Path (Join-Path $Root '.vercel\project.json')) { Add-Row 'Vercel link' 'PASS' } else { Add-Row 'Vercel link' 'OPEN' 'run npx vercel login, then npx vercel link' }
Write-Report 'READY: all automatic checks passed. Waiting for Adil''s go before W2'
[console]::beep(900, 300); [console]::beep(1200, 500)
Write-Host "Stopped before production writes. Report: $ReportPath" -ForegroundColor Green
