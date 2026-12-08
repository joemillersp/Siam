[CmdletBinding()]
param(
    [switch]$NoBrowser,
    [switch]$Stop
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$runtimeDir = Join-Path $repoRoot '.siam'
$sessionPath = Join-Path $runtimeDir 'session.json'
$apiUrl = 'http://127.0.0.1:5256'
$uiUrl = 'http://127.0.0.1:5173'

function Test-SessionOwner($session) {
    $owner = Get-Process -Id $session.pid -ErrorAction SilentlyContinue
    return $null -ne $owner -and $owner.StartTime.ToUniversalTime().Ticks.ToString() -eq $session.startedAt
}

if ($Stop) {
    if (Test-Path -LiteralPath $sessionPath) {
        $session = Get-Content -LiteralPath $sessionPath -Raw | ConvertFrom-Json
        if ($session.token -match '^[a-f0-9]{32}$' -and (Test-SessionOwner $session)) {
            $signal = Join-Path $runtimeDir ("stop-{0}.signal" -f $session.token)
            Set-Content -LiteralPath $signal -Value 'stop'
            for ($attempt = 0; $attempt -lt 50 -and (Test-Path -LiteralPath $sessionPath); $attempt++) {
                Start-Sleep -Milliseconds 100
            }
            if (Test-Path -LiteralPath $sessionPath) { throw 'Siam has not stopped yet. Close its launcher terminal.' }
            Write-Host 'Siam stopped.'
        }
    }
    exit 0
}

$lock = $null
$job = $null
$stopSignal = $null
$ownsSession = $false
$exitCode = 0
try {
    New-Item -ItemType Directory -Path $runtimeDir -Force | Out-Null
    try {
        $lock = [System.IO.File]::Open((Join-Path $runtimeDir 'launcher.lock'), 'OpenOrCreate', 'ReadWrite', 'None')
    } catch {
        throw 'Siam is already starting or running from this folder. Stop that session before starting another.'
    }

    Write-Host 'SIAM_STARTING'
    $dotnet = (Get-Command dotnet.exe -ErrorAction Stop).Source
    $node = (Get-Command node.exe -ErrorAction Stop).Source
    $vite = Join-Path $repoRoot 'siam-ui/node_modules/vite/bin/vite.js'
    if (!(Test-Path -LiteralPath $vite)) {
        throw 'UI dependencies are missing. Nothing was installed. Ask before installing the dependencies with npm ci.'
    }
    if (!(Test-Path -LiteralPath (Join-Path $repoRoot 'Siam/obj/project.assets.json'))) {
        throw 'Cached .NET dependencies are missing. Nothing was restored. Ask before restoring with dotnet restore Siam.sln.'
    }

    foreach ($port in @(5256, 5173)) {
        $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $port)
        $listener.Server.ExclusiveAddressUse = $true
        try { $listener.Start() } catch { throw "Port $port is already in use. Stop the other server before launching Siam." }
        finally { $listener.Stop() }
    }

    Push-Location $repoRoot
    try {
        & $dotnet build Siam/Siam.Api.csproj --no-restore --nologo
        if ($LASTEXITCODE -ne 0) { throw 'The API build failed. No packages were installed or restored.' }
    } finally { Pop-Location }

    # A Windows job owns both servers. Windows closes the job and all its processes
    # even if the terminal is closed or the VS Code background task is terminated.
    $previousTemp = $env:TEMP
    $previousTmp = $env:TMP
    try {
        $env:TEMP = $runtimeDir
        $env:TMP = $runtimeDir
        Add-Type -TypeDefinition @'
using System;
using System.ComponentModel;
using System.Diagnostics;
using System.Runtime.InteropServices;

public sealed class SiamProcessJob : IDisposable
{
    [StructLayout(LayoutKind.Sequential)] struct BasicLimits {
        public long PerProcessUserTimeLimit, PerJobUserTimeLimit;
        public uint LimitFlags;
        public UIntPtr MinimumWorkingSetSize, MaximumWorkingSetSize;
        public uint ActiveProcessLimit;
        public UIntPtr Affinity;
        public uint PriorityClass, SchedulingClass;
    }
    [StructLayout(LayoutKind.Sequential)] struct IoCounters {
        public ulong ReadOperations, WriteOperations, OtherOperations, ReadBytes, WriteBytes, OtherBytes;
    }
    [StructLayout(LayoutKind.Sequential)] struct ExtendedLimits {
        public BasicLimits Basic;
        public IoCounters Io;
        public UIntPtr ProcessMemoryLimit, JobMemoryLimit, PeakProcessMemoryUsed, PeakJobMemoryUsed;
    }
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern IntPtr CreateJobObject(IntPtr attributes, string name);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool SetInformationJobObject(IntPtr job, int kind, ref ExtendedLimits limits, uint length);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
    IntPtr handle;
    public SiamProcessJob() {
        handle = CreateJobObject(IntPtr.Zero, null);
        if (handle == IntPtr.Zero) throw new Win32Exception();
        var limits = new ExtendedLimits();
        limits.Basic.LimitFlags = 0x2000; // JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
        if (!SetInformationJobObject(handle, 9, ref limits, (uint)Marshal.SizeOf(limits))) {
            var error = new Win32Exception(); Dispose(); throw error;
        }
    }
    public void Add(Process process) {
        if (!AssignProcessToJobObject(handle, process.Handle)) {
            var error = new Win32Exception();
            try { process.Kill(); } catch { }
            throw error;
        }
    }
    public void Dispose() { if (handle != IntPtr.Zero) { CloseHandle(handle); handle = IntPtr.Zero; } }
}
'@
    } finally {
        $env:TEMP = $previousTemp
        $env:TMP = $previousTmp
    }
    $job = New-Object SiamProcessJob
    $token = [Guid]::NewGuid().ToString('N')
    $stopSignal = Join-Path $runtimeDir ("stop-{0}.signal" -f $token)
    @{ pid = $PID; startedAt = (Get-Process -Id $PID).StartTime.ToUniversalTime().Ticks.ToString(); token = $token } |
        ConvertTo-Json | Set-Content -LiteralPath $sessionPath
    $ownsSession = $true

    $previousEnvironment = $env:ASPNETCORE_ENVIRONMENT
    $previousDotnetEnvironment = $env:DOTNET_ENVIRONMENT
    try {
        $env:ASPNETCORE_ENVIRONMENT = 'Development'
        $env:DOTNET_ENVIRONMENT = 'Development'
        $apiDll = Join-Path $repoRoot 'Siam/bin/Debug/net8.0/Siam.Api.dll'
        $api = Start-Process -FilePath $dotnet -ArgumentList @(('"{0}"' -f $apiDll), '--urls', $apiUrl) -WorkingDirectory (Join-Path $repoRoot 'Siam') -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $runtimeDir 'api.log') -RedirectStandardError (Join-Path $runtimeDir 'api-error.log')
        $job.Add($api)
    } finally {
        $env:ASPNETCORE_ENVIRONMENT = $previousEnvironment
        $env:DOTNET_ENVIRONMENT = $previousDotnetEnvironment
    }
    $ui = Start-Process -FilePath $node -ArgumentList @(('"{0}"' -f $vite), '--config', 'vite.config.ts') -WorkingDirectory (Join-Path $repoRoot 'siam-ui') -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $runtimeDir 'ui.log') -RedirectStandardError (Join-Path $runtimeDir 'ui-error.log')
    $job.Add($ui)

    $deadline = [DateTime]::UtcNow.AddSeconds(60)
    $ready = $false
    while ([DateTime]::UtcNow -lt $deadline) {
        if ($api.HasExited -or $ui.HasExited) { throw 'A server exited during startup. See the .siam logs.' }
        if (Test-Path -LiteralPath $stopSignal) { throw 'Startup was stopped.' }
        try {
            $apiResponse = Invoke-WebRequest -UseBasicParsing -Uri "$apiUrl/swagger/v1/swagger.json" -TimeoutSec 2
            $uiResponse = Invoke-WebRequest -UseBasicParsing -Uri $uiUrl -TimeoutSec 2
            if ($apiResponse.StatusCode -eq 200 -and $uiResponse.StatusCode -eq 200) { $ready = $true; break }
        } catch { Start-Sleep -Milliseconds 200 }
    }
    if (!$ready) { throw 'The servers did not become ready within 60 seconds. See the .siam logs.' }

    Write-Host "SIAM_READY $uiUrl"
    Write-Host 'Keep this window open while playing. Press Ctrl+C or close it to stop both servers.'
    Write-Host "Server logs: $runtimeDir"
    if (!$NoBrowser) { Start-Process -FilePath $uiUrl }
    while (!(Test-Path -LiteralPath $stopSignal)) {
        if ($api.HasExited -or $ui.HasExited) { throw 'A server stopped unexpectedly. See the .siam logs.' }
        Start-Sleep -Milliseconds 200
    }
} catch {
    Write-Host "Siam: $($_.Exception.Message)" -ForegroundColor Red
    $exitCode = 1
} finally {
    if ($null -ne $job) { $job.Dispose() }
    if ($ownsSession) {
        Remove-Item -LiteralPath $sessionPath -Force -ErrorAction SilentlyContinue
        Remove-Item -LiteralPath $stopSignal -Force -ErrorAction SilentlyContinue
    }
    if ($null -ne $lock) { $lock.Dispose() }
}
exit $exitCode
