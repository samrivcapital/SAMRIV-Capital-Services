# SAMRIV Fund X-Ray - uploads hand-downloaded AMC portfolio files to GitHub.
#
# Save each month's portfolio Excel/zip into  D:\SAMRIV X-RAY\<AMC>\  (e.g. D:\SAMRIV X-RAY\ICICI\).
# This script (run once a day at 7 pm by Windows Task Scheduler, see install-xray-sync.cmd) copies new files into
# xray-uploads/<amc-id>/ of the SAMRIV-Capital-Services repository and pushes them. GitHub then rebuilds
# Fund X-Ray and samriv.in updates by itself. A log is kept in D:\SAMRIV X-RAY\sync-log.txt.

param([switch]$Install)
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path          # the folder this script sits in
$Repo = Join-Path $Root '.github-sync'                          # hidden working copy (only xray-uploads)
$Url  = 'https://github.com/samrivcapital/SAMRIV-Capital-Services.git'
$Log  = Join-Path $Root 'sync-log.txt'

# your folder name  ->  folder on GitHub
$Map = [ordered]@{
  'ICICI'         = 'icici-prudential'
  'HDFC'          = 'hdfc'
  'Kotak'         = 'kotak-mahindra'
  'Tata'          = 'tata'
  'Union'         = 'union'
  'Canara Robeco' = 'canara-robeco'
  'Edelweiss'     = 'edelweiss'
  'PGIM'          = 'pgim-india'
  'WhiteOak'      = 'whiteoak-capital'
  'ITI'           = 'iti'
  'Navi'          = 'navi'
  'JM Financial'  = 'jm-financial'
  'AlphaGrep'     = 'alphagrep'
  'Bandhan'       = 'bandhan'
}

function Say($t) { $line = (Get-Date -Format 'yyyy-MM-dd HH:mm') + '  ' + $t; Add-Content -Path $Log -Value $line; Write-Host $line }
function RunGit { & git.exe @args; if ($LASTEXITCODE -ne 0) { throw "git $($args -join ' ') failed" } }

try {
  if (-not (Get-Command git -ErrorAction SilentlyContinue)) { throw 'Git is not installed. Install it from https://git-scm.com/download/win and run this again.' }
  foreach ($n in $Map.Keys) { New-Item -ItemType Directory -Force -Path (Join-Path $Root $n) | Out-Null }

  if ((Test-Path $Repo) -and -not (Test-Path (Join-Path $Repo '.git'))) { Remove-Item $Repo -Recurse -Force }   # left over from a failed first run
  if (-not (Test-Path (Join-Path $Repo '.git'))) {
    Say 'First run: downloading the upload folders from GitHub (a GitHub sign-in window may open once).'
    RunGit clone --depth 1 --filter=blob:none --sparse $Url $Repo
    RunGit -C $Repo sparse-checkout set xray-uploads
    attrib +h "$Repo" | Out-Null
  }
  RunGit -C $Repo pull --rebase --quiet

  $added = 0
  foreach ($n in $Map.Keys) {
    $src = Join-Path $Root $n
    $dst = Join-Path $Repo ('xray-uploads\' + $Map[$n])
    New-Item -ItemType Directory -Force -Path $dst | Out-Null
    Get-ChildItem -Path $src -File | Where-Object { $_.Extension -match '^\.(xlsx?|xlsb|zip)$' } | ForEach-Object {
      $to = Join-Path $dst $_.Name
      if (-not (Test-Path $to) -or (Get-Item $to).Length -ne $_.Length) { Copy-Item $_.FullName $to -Force; $added++; Say "new file: $n\$($_.Name)" }
    }
  }
  if ($Install) {
    # daily at 7 pm; if the computer was off then, it runs as soon as it is switched on
    $act = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument ('-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $MyInvocation.MyCommand.Path + '"')
    $trg = New-ScheduledTaskTrigger -Daily -At '7:00 PM'
    $set = New-ScheduledTaskSettingsSet -StartWhenAvailable -DontStopIfGoingOnBatteries -AllowStartIfOnBatteries
    Register-ScheduledTask -TaskName 'SAMRIV X-Ray sync' -Action $act -Trigger $trg -Settings $set -Force | Out-Null
    Say 'Scheduled: every day at 7 pm (or as soon as the computer is next on).'
  }
  RunGit -C $Repo add -f xray-uploads                            # -f: the website ignores .zip files elsewhere
  $pending = @(& git.exe -C $Repo diff --cached --name-only)
  if ($pending.Count -eq 0) { Say 'Nothing new.'; exit 0 }
  $added = $pending.Count
  RunGit -C $Repo -c user.name='SAMRIV' -c user.email='samriv-xray-sync@users.noreply.github.com' commit -q -m "Fund X-Ray: $added portfolio file(s) uploaded"
  RunGit -C $Repo push -q
  Say "Uploaded $added file(s). samriv.in will update in about 10 minutes."
} catch {
  Say ('PROBLEM: ' + $_.Exception.Message)
  exit 1
}
