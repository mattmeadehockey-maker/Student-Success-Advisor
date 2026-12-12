<#
.SYNOPSIS
  Deploys master to the live site (the "ssadvisor" app on Fly) one safe step at a time, and stops at the first problem.

.DESCRIPTION
  Run it from the project folder, on master:   .\scripts\deploy.ps1

  1. Refuses unless you are on master with no uncommitted changes to tracked files.
  2. Checks the migration journal (numbers in order, timestamps always rising, or Drizzle would skip a migration).
  3. Runs typecheck, lint and the tests. They must all pass.
  4. Checks you are signed in to Fly.
  5. Backs up the live database, confirms the new backup file exists and is not empty, and keeps a copy of it under a
     name that nothing overwrites (pre-deploy-<time>.db; the newest 5 are kept).
  6. Deploys with --ha=false (the app must run on exactly one machine).
  7. Waits up to 2 minutes for /healthz to answer ok.
  8. Prints the recent releases and the line to roll back.

  -DryRun prints every step and runs only the read-only checks (git, journal). It never calls Fly, never runs the
  tests and never deploys. It still tells you whether the real run would refuse, and why.

.EXAMPLE
  .\scripts\deploy.ps1 -DryRun
#>
[CmdletBinding()]
param(
  [switch]$DryRun,
  [string]$App = "ssadvisor",
  [string]$HealthUrl = "https://studentsuccessadvisor.com/healthz",
  [int]$WaitSeconds = 120
)

$ErrorActionPreference = "Stop"
$script:n = 0
$script:problems = @()

function Step([string]$text) {
  $script:n++
  Write-Host ""
  Write-Host ("[{0}] {1}" -f $script:n, $text) -ForegroundColor Cyan
}
function Good([string]$text) { Write-Host "  ok: $text" -ForegroundColor Green }
function Say([string]$text) { Write-Host "  $text" }
function Would([string]$text) { Write-Host "  would run: $text" -ForegroundColor DarkGray }

# A step failed. A real run stops here. A dry run records it, keeps going, and fails at the end.
function Refuse([string]$why) {
  if ($DryRun) {
    Write-Host "  WOULD REFUSE: $why" -ForegroundColor Yellow
    $script:problems += $why
  } else {
    Write-Host "  STOP: $why" -ForegroundColor Red
    Write-Host "  Nothing was deployed after this point." -ForegroundColor Red
    exit 1
  }
}

# Runs a command-line program. Windows PowerShell 5.1 turns every line a program writes to stderr (fly prints
# "Connecting to ..." there, npm prints notices) into a terminating error while $ErrorActionPreference is "Stop", which
# stopped the deploy at the backup even though the program succeeded. So here stderr is just text, and only the exit
# code decides. -Show prints each line as it arrives (tests and the deploy take minutes); otherwise the lines are returned.
function Native([scriptblock]$cmd, [switch]$Show) {
  $previous = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  try {
    if ($Show) { & $cmd 2>&1 | ForEach-Object { Write-Host "  $_" } }
    else { return @(& $cmd 2>&1 | ForEach-Object { "$_" }) }
  } finally { $ErrorActionPreference = $previous }
}

# Runs a command and stops (or records, in a dry run) if it exits with an error.
function Check([string]$what, [scriptblock]$cmd) {
  Native $cmd -Show
  if ($LASTEXITCODE -ne 0) { Refuse "$what failed (exit code $LASTEXITCODE)." }
}

# Output of a command, one string; refuses if it fails.
function Capture([string]$what, [scriptblock]$cmd) {
  $out = Native $cmd
  if ($LASTEXITCODE -ne 0) { Refuse "$what failed (exit code $LASTEXITCODE)."; return "" }
  return (($out | Out-String).Trim())
}

if ($DryRun) { Write-Host "DRY RUN: nothing will be sent to Fly and nothing will be deployed." -ForegroundColor Yellow }

# 1. Branch and working tree ------------------------------------------------
Step "Check the branch and the working tree"
$branch = (git rev-parse --abbrev-ref HEAD).Trim()
if ($branch -ne "master") { Refuse "You are on '$branch'. Deploys come from master only (git checkout master)." } else { Good "on master" }
$dirty = (git status --porcelain --untracked-files=no | Out-String).Trim()
if ($dirty) { Refuse "There are uncommitted changes to tracked files:`n$dirty`n  Commit or discard them first (another session may be editing this folder)." } else { Good "no uncommitted changes" }
$commit = (git log --oneline -1 | Out-String).Trim()
Say "deploying: $commit"

# 2. Migration journal ------------------------------------------------------
Step "Check the migration journal"
$journalScript = @'
const j = JSON.parse(require("fs").readFileSync("drizzle/meta/_journal.json", "utf8"));
const fs = require("fs");
let prev = -1, last = 0, bad = [];
for (const e of j.entries) {
  if (e.when <= last) bad.push(e.tag + " has a timestamp that is not later than the one before it");
  if (e.idx <= prev) bad.push(e.tag + " is out of order");
  if (!fs.existsSync("drizzle/" + e.tag + ".sql")) bad.push(e.tag + ".sql is missing");
  prev = e.idx; last = e.when;
}
if (bad.length) { console.log(bad.join("\n")); process.exit(1); }
console.log(j.entries.length + " migrations, in order");
'@
# Written to a file: Windows PowerShell 5.1 strips the double quotes from a script passed to node -e.
$journalFile = Join-Path ([System.IO.Path]::GetTempPath()) "check-journal.js"
Set-Content -Path $journalFile -Value $journalScript -Encoding ASCII
$journal = (node $journalFile | Out-String).Trim()
$journalExit = $LASTEXITCODE
Remove-Item $journalFile -ErrorAction SilentlyContinue
if ($journalExit -ne 0) { Refuse "The migration journal is not safe: $journal" } else { Good $journal }

# 3. Typecheck, lint, tests -------------------------------------------------
Step "Typecheck, lint and tests must pass"
if ($DryRun) {
  Would "npm run typecheck; npm run lint; npm test"
} else {
  Check "typecheck" { npm run typecheck }
  Check "lint" { npm run lint }
  Check "tests" { npm test }
  Good "typecheck, lint and tests passed"
}

# 4. Fly sign-in ------------------------------------------------------------
Step "Check you are signed in to Fly"
if ($DryRun) {
  Would "fly auth whoami"
} else {
  $who = Capture "fly auth whoami" { fly auth whoami }
  Good "signed in as $who"
}

# 5. Backup -----------------------------------------------------------------
Step "Back up the live database and prove the file is there"
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$copy = "/app/data/backups/pre-deploy-$stamp.db"
if ($DryRun) {
  Would "fly ssh console -a $App -u node -C `"npm run backup`""
  Would "fly ssh console -a $App -u node -C `"find /app/data/backups -name app-*.db -mmin -10 -size +0`"   (the new file must be listed)"
  Would "fly ssh console -a $App -u node -C `"cp <that file> $copy`"   (a copy nothing overwrites)"
  Would "keep only the newest 5 pre-deploy-*.db files"
} else {
  Check "the backup" { fly ssh console -a $App -u node -C "npm run backup" }
  $found = Capture "looking for the new backup" { fly ssh console -a $App -u node -C "find /app/data/backups -name app-*.db -mmin -10 -size +0" }
  $file = ($found -split "`r?`n" | Where-Object { $_ -match "/app-.*\.db$" } | Select-Object -First 1)
  if (-not $file) { Refuse "No fresh, non-empty backup file was found on the server. Not deploying." }
  else {
    Good "backup file: $file"
    Check "copying the backup" { fly ssh console -a $App -u node -C "cp $file $copy" }
    $size = Capture "checking the copy" { fly ssh console -a $App -u node -C "find $copy -size +0" }
    if ($size -notmatch "pre-deploy-") { Refuse "The safety copy was not created. Not deploying." }
    else {
      Good "safety copy: $copy"
      Native { fly ssh console -a $App -u node -C "sh -c 'ls -t /app/data/backups/pre-deploy-*.db | tail -n +6 | xargs -r rm -f'" } | Out-Null
    }
  }
}

# 6. Deploy -----------------------------------------------------------------
Step "Deploy"
if ($DryRun) {
  Would "fly deploy -a $App --ha=false"
} else {
  Check "the deploy" { fly deploy -a $App --ha=false }
  Good "deploy command finished"
}

# 7. Wait for /healthz ------------------------------------------------------
Step "Wait up to $WaitSeconds seconds for $HealthUrl to say ok"
if ($DryRun) {
  Would "poll $HealthUrl every 5 seconds until it returns 200 and 'ok'"
} else {
  $deadline = (Get-Date).AddSeconds($WaitSeconds)
  $healthy = $false
  while ((Get-Date) -lt $deadline) {
    try {
      $r = Invoke-WebRequest -Uri $HealthUrl -UseBasicParsing -TimeoutSec 10
      if ($r.StatusCode -eq 200 -and $r.Content.Trim() -eq "ok") { $healthy = $true; break }
    } catch { }
    Start-Sleep -Seconds 5
  }
  if ($healthy) { Good "healthy" }
  else {
    Write-Host "  The site did not answer ok within $WaitSeconds seconds." -ForegroundColor Red
    Write-Host "  Look: fly logs -a $App" -ForegroundColor Red
    Write-Host "  Roll back with the line below, then restore the backup if the release changed the database." -ForegroundColor Red
    $script:problems += "The site was not healthy after the deploy."
  }
}

# 8. Releases and rollback --------------------------------------------------
Step "Recent releases, and how to roll back"
if ($DryRun) {
  Would "fly releases -a $App"
} else {
  Native { fly releases -a $App } | Select-Object -First 5
}
Say "Roll back:  fly releases --image -a $App   then   fly deploy -a $App --image <image from the line you want> --ha=false"
Say "The database only moves forward. If the release changed it, restore: $copy (see docs/deploy.md section 5)."

Write-Host ""
if ($script:problems.Count -gt 0) {
  if ($DryRun) {
    Write-Host ("DRY RUN: a real run would refuse for {0} reason(s):" -f $script:problems.Count) -ForegroundColor Yellow
    $script:problems | ForEach-Object { Write-Host "  - $_" -ForegroundColor Yellow }
  } else {
    Write-Host "Finished with problems:" -ForegroundColor Red
    $script:problems | ForEach-Object { Write-Host "  - $_" -ForegroundColor Red }
  }
  exit 1
}
if ($DryRun) { Write-Host "DRY RUN: a real run would go ahead. Nothing was sent to Fly." -ForegroundColor Green }
else { Write-Host "Deployed and healthy." -ForegroundColor Green }
exit 0
