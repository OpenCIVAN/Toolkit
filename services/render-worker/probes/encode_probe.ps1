# SPDX-License-Identifier: BSD-3-Clause
<#
.SYNOPSIS
  M0.4 probe 3: can this machine encode H.264 with NVENC under Smart App Control, and how many
  encodes can run at the same time?

.DESCRIPTION
  Uses ffmpeg only if it is already on PATH (it never installs anything). Writes temporary files
  to %TEMP%\civa-probe and starts and stops ffmpeg processes; it changes nothing else.

    1. is ffmpeg present and allowed to run, and is h264_nvenc compiled in
    2. one 5 s 1080p72 encode with h264_nvenc to a .h264 file (does it work, how fast)
    3. starts encodes one by one until one fails: the number that ran is the concurrent
       NVENC session limit of this GPU and driver (AQ-3)

  Prints one PROBE_JSON line at the end; paste the whole output back.

  If ffmpeg is missing:  winget install Gyan.FFmpeg   (then open a new PowerShell window)
  Run:  powershell -ExecutionPolicy Bypass -File .\encode_probe.ps1
#>
[CmdletBinding()]
param(
    [string]$Ffmpeg = "ffmpeg",
    [int]$MaxSessions = 12,
    [int]$Seconds = 5
)

$ErrorActionPreference = "Continue"
$work = Join-Path $env:TEMP "civa-probe"
New-Item -ItemType Directory -Force -Path $work | Out-Null
$result = [ordered]@{
    probe          = "encode"
    ffmpeg         = $null
    allowed_to_run = $false
    nvenc_listed   = $false
    single_encode  = $null
    max_concurrent = $null
    note           = ""
}

function Finish([string]$verdict) {
    $result.note = $verdict
    Write-Host ""
    Write-Host ("PROBE_JSON " + ($result | ConvertTo-Json -Compress))
    Write-Host ""
    Write-Host ("VERDICT: " + $verdict)
    exit 0
}

function Start-Encode([string]$Exe, [string[]]$FfArgs, [string]$Tag) {
    $err = Join-Path $work ($Tag + ".err.txt")
    $out = Join-Path $work ($Tag + ".out.txt")
    try {
        $p = Start-Process -FilePath $Exe -ArgumentList $FfArgs -NoNewWindow -PassThru `
            -RedirectStandardError $err -RedirectStandardOutput $out
        $null = $p.Handle   # keeps the handle so ExitCode is readable after exit
        return [pscustomobject]@{ Started = $true; Process = $p; ErrFile = $err; Error = $null }
    }
    catch {
        return [pscustomobject]@{ Started = $false; Process = $null; ErrFile = $err; Error = $_.Exception.Message }
    }
}

function Tail([string]$Path) {
    if (Test-Path $Path) { return ((Get-Content $Path -Tail 3) -join " | ") }
    return ""
}

# ---- 1. ffmpeg present and allowed to run?
$cmd = Get-Command $Ffmpeg -ErrorAction SilentlyContinue
if (-not $cmd) {
    Write-Host "ffmpeg was not found on PATH."
    Write-Host "Install it with:  winget install Gyan.FFmpeg   then open a NEW PowerShell window and run this again."
    Finish "ffmpeg not installed; nothing was tested"
}
$exe = $cmd.Source
Write-Host "ffmpeg path : $exe"
try {
    $result.ffmpeg = (& $exe -version 2>&1 | Select-Object -First 1).ToString()
    $result.allowed_to_run = $true
}
catch {
    Write-Host ("BLOCKED: " + $_.Exception.Message)
    Finish "ffmpeg is blocked by the system (likely Smart App Control); NVENC via ffmpeg is not available"
}
Write-Host "ffmpeg      : $($result.ffmpeg)"

$encoders = (& $exe -hide_banner -encoders 2>&1 | Out-String)
$result.nvenc_listed = [bool]($encoders -match "h264_nvenc")
Write-Host "h264_nvenc compiled in : $($result.nvenc_listed)"
if (-not $result.nvenc_listed) { Finish "this ffmpeg build has no h264_nvenc" }

# ---- 2. one real encode
$outFile = Join-Path $work "probe-nvenc.h264"
Remove-Item $outFile -ErrorAction SilentlyContinue
$frames = $Seconds * 72
$args1 = @("-hide_banner", "-y", "-f", "lavfi", "-i", "testsrc2=size=1920x1080:rate=72", "-t", "$Seconds",
    "-c:v", "h264_nvenc", "-b:v", "6M", "-bf", "0", "-g", "72", "-f", "h264", "`"$outFile`"")
$sw = [Diagnostics.Stopwatch]::StartNew()
$one = Start-Encode $exe $args1 "single"
if (-not $one.Started) {
    Write-Host ("BLOCKED: " + $one.Error)
    $result.single_encode = "could not start"
    Finish "ffmpeg could not start an encode: $($one.Error)"
}
$one.Process.WaitForExit()
$sw.Stop()
$ok = ($one.Process.ExitCode -eq 0) -and (Test-Path $outFile) -and ((Get-Item $outFile).Length -gt 0)
if ($ok) {
    $secs = [math]::Round($sw.Elapsed.TotalSeconds, 2)
    $fps = [math]::Round($frames / $sw.Elapsed.TotalSeconds, 1)
    $size = (Get-Item $outFile).Length
    $result.single_encode = [ordered]@{ ok = $true; seconds = $secs; encode_fps = $fps; bytes = $size; file = $outFile }
    Write-Host "single NVENC encode : OK, $frames frames in $secs s ($fps fps incl. startup), $size bytes -> $outFile"
}
else {
    $why = Tail $one.ErrFile
    $result.single_encode = [ordered]@{ ok = $false; exit_code = $one.Process.ExitCode; error = $why }
    Write-Host "single NVENC encode : FAILED (exit code $($one.Process.ExitCode)): $why"
    Finish "h264_nvenc encode failed: $why"
}

# ---- 3. concurrent session limit
Write-Host ""
Write-Host "Starting encodes one by one (each runs up to 120 s) until one fails..."
$running = @()
$limit = $null
$failure = ""
for ($n = 1; $n -le $MaxSessions; $n++) {
    $args2 = @("-hide_banner", "-y", "-f", "lavfi", "-i", "testsrc2=size=1280x720:rate=30", "-t", "120",
        "-c:v", "h264_nvenc", "-b:v", "3M", "-f", "null", "-")
    $s = Start-Encode $exe $args2 ("session" + $n)
    if (-not $s.Started) { $limit = $n - 1; $failure = $s.Error; break }
    Start-Sleep -Seconds 3
    if ($s.Process.HasExited) {
        $limit = $n - 1
        $failure = Tail $s.ErrFile
        break
    }
    $running += $s
    Write-Host "  session $n running"
}
foreach ($s in $running) {
    if (-not $s.Process.HasExited) { Stop-Process -Id $s.Process.Id -Force -ErrorAction SilentlyContinue }
}
if ($null -eq $limit) {
    $result.max_concurrent = "at least $MaxSessions"
    Write-Host "No failure up to $MaxSessions concurrent sessions (limit not reached)."
}
else {
    $result.max_concurrent = $limit
    Write-Host "Session $($limit + 1) failed: $failure"
    Write-Host "Concurrent NVENC sessions that ran: $limit"
}
Finish "NVENC works through ffmpeg; concurrent sessions: $($result.max_concurrent)"
