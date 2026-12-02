# SkyPond 一键修复权限
# 用法：双击同目录的「一键修复权限.bat」；或运行：
#   powershell -NoProfile -ExecutionPolicy Bypass -File .\fix-permissions.ps1 -Action Auto
# 原则：能自动修的当场修；修不了的给出 E01–E09 错误代码、原因和处理入口。
#       不删除池塘数据，不自动创建账户，不静默改 UAC。

param(
    [ValidateSet('Auto', 'Diagnose', 'FixFlags', 'FixUAC', 'OpenUsers')]
    [string]$Action = 'Auto',
    [switch]$NoLaunch,
    [switch]$Elevated,
    [switch]$NoPause
)

$ErrorActionPreference = 'Stop'
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$Exe = Join-Path $ScriptDir 'SkyPond.exe'
$Doc = Join-Path $ScriptDir '常见问题解决方案.md'
$LogDir = Join-Path $env:LOCALAPPDATA 'SkyPond'
$ScriptLog = Join-Path $LogDir 'permission-fix.log'
$AppLog = Join-Path $LogDir 'error.log'
$BackupPath = Join-Path $LogDir 'permission-fix-backup.json'
$RequiredVersion = [version]'1.3.0.0'

function Write-Log([string]$Message) {
    try {
        if (-not (Test-Path -LiteralPath $LogDir)) {
            New-Item -ItemType Directory -Path $LogDir -Force | Out-Null
        }
        $line = '[{0}] {1}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Message
        [IO.File]::AppendAllText($ScriptLog, $line + "`r`n", (New-Object Text.UTF8Encoding($false)))
    } catch { }
}

function Test-IsElevated {
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    $principal = New-Object Security.Principal.WindowsPrincipal($identity)
    return $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

function Get-CurrentSid {
    return ([Security.Principal.WindowsIdentity]::GetCurrent()).User.Value
}

function Get-UacState {
    $key = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System'
    $defaults = [pscustomobject]@{
        EnableLUA = 1
        ConsentPromptBehaviorAdmin = 5
        FilterAdministratorToken = 0
    }
    try {
        $props = Get-ItemProperty -LiteralPath $key -ErrorAction Stop
        return [pscustomobject]@{
            EnableLUA = $(if ($null -ne $props.EnableLUA) { [int]$props.EnableLUA } else { 1 })
            ConsentPromptBehaviorAdmin = $(if ($null -ne $props.ConsentPromptBehaviorAdmin) { [int]$props.ConsentPromptBehaviorAdmin } else { 5 })
            FilterAdministratorToken = $(if ($null -ne $props.FilterAdministratorToken) { [int]$props.FilterAdministratorToken } else { 0 })
        }
    } catch {
        return $defaults
    }
}

function Get-CompatFlags {
    $paths = @(
        @{ Hive = 'HKCU'; Path = 'HKCU:\Software\Microsoft\Windows NT\CurrentVersion\AppCompatFlags\Layers' },
        @{ Hive = 'HKLM'; Path = 'HKLM:\Software\Microsoft\Windows NT\CurrentVersion\AppCompatFlags\Layers' }
    )
    $found = @()
    foreach ($item in $paths) {
        if (-not (Test-Path -LiteralPath $item.Path)) { continue }
        try {
            $props = (Get-ItemProperty -LiteralPath $item.Path -ErrorAction Stop).PSObject.Properties
            foreach ($prop in $props) {
                if ($prop.Name -like 'PS*') { continue }
                if ($prop.Name -like '*SkyPond.exe*') {
                    $found += [pscustomobject]@{ Hive = $item.Hive; Name = $prop.Name; Value = [string]$prop.Value }
                }
            }
        } catch {
            Write-Log ("读取兼容性标记失败/{0}: {1}" -f $item.Hive, $_.Exception.Message)
        }
    }
    return @($found)
}

function Remove-CompatFlags {
    $removed = 0
    $failed = @()
    $paths = @(
        @{ Hive = 'HKCU'; Path = 'HKCU:\Software\Microsoft\Windows NT\CurrentVersion\AppCompatFlags\Layers' },
        @{ Hive = 'HKLM'; Path = 'HKLM:\Software\Microsoft\Windows NT\CurrentVersion\AppCompatFlags\Layers' }
    )
    foreach ($item in $paths) {
        if (-not (Test-Path -LiteralPath $item.Path)) { continue }
        try {
            $props = (Get-ItemProperty -LiteralPath $item.Path -ErrorAction Stop).PSObject.Properties
            foreach ($prop in $props) {
                if ($prop.Name -like 'PS*') { continue }
                if ($prop.Name -like '*SkyPond.exe*') {
                    Remove-ItemProperty -LiteralPath $item.Path -Name $prop.Name -ErrorAction Stop
                    $removed++
                    Write-Host ("  [已修复] 删除 {0} 中的标记：{1}" -f $item.Hive, $prop.Name) -ForegroundColor Green
                    Write-Log ("已删除兼容性标记/{0}: {1}" -f $item.Hive, $prop.Name)
                }
            }
        } catch {
            $failed += $item.Hive
            Write-Host ("  [未修复] {0} 中的标记需要管理员权限：{1}" -f $item.Hive, $_.Exception.Message) -ForegroundColor Yellow
            Write-Log ("删除兼容性标记失败/{0}: {1}" -f $item.Hive, $_.Exception.Message)
        }
    }
    return [pscustomobject]@{ Removed = $removed; Failed = @($failed) }
}

function Get-ShortcutWarnings {
    $warnings = @()
    foreach ($dir in @($ScriptDir, (Join-Path $env:USERPROFILE 'Desktop'))) {
        if (-not (Test-Path -LiteralPath $dir)) { continue }
        try {
            Get-ChildItem -LiteralPath $dir -Filter '*.lnk' -File -ErrorAction SilentlyContinue | Where-Object {
                $_.Name -like '*Sky*' -or $_.Name -like '*方塘*'
            } | ForEach-Object { $warnings += $_.FullName }
        } catch { }
    }
    return @($warnings)
}

function Get-AppVersion {
    try {
        $text = (Get-Item -LiteralPath $Exe -ErrorAction Stop).VersionInfo.FileVersion
        return [version]$text.Trim()
    } catch { return $null }
}

function Test-WebView2Runtime {
    $dll = Join-Path $ScriptDir 'Microsoft.Web.WebView2.Core.dll'
    if (-not (Test-Path -LiteralPath $dll)) { return 'unknown' }
    try {
        Add-Type -Path $dll -ErrorAction Stop
        $version = [Microsoft.Web.WebView2.Core.CoreWebView2Environment]::GetAvailableBrowserVersionString()
        if ([string]::IsNullOrWhiteSpace($version)) { return 'missing' }
        return 'ok'
    } catch {
        $typeName = ''
        try { $typeName = $_.Exception.GetType().Name } catch { }
        if ($typeName -like '*WebView2RuntimeNotFound*' -or $_.Exception.Message -match 'WebView2 Runtime') { return 'missing' }
        return 'unknown'
    }
}

function Get-ErrorInfo([string]$Code) {
    switch ($Code) {
        'E01' { return [pscustomobject]@{ Code = 'E01'; Title = '旧版本包'; Why = '当前 exe 不是 1.3.0，旧版只要检测到自己高权限就会拒绝，不比较资源管理器。'; Action = '换成 1.3.0 完整包，解压到新目录；不要运行旧的 SkyPond 目录、旧快捷方式或旧的 0-点我启动.bat。'; Doc = '第 4.1 节' } }
        'E02' { return [pscustomobject]@{ Code = 'E02'; Title = '缺少 web 目录'; Why = '没有完整解压，SkyPond.exe 找不到 web\index.html。'; Action = '把整个 zip 解压成一个文件夹，确认 SkyPond.exe 和 web 文件夹在同一层，再双击 exe。'; Doc = '第 4.2 节' } }
        'E03' { return [pscustomobject]@{ Code = 'E03'; Title = '缺少 WebView2 运行时'; Why = 'Windows 10 没有安装 Microsoft Edge WebView2 Runtime，网页无法加载。'; Action = '脚本会打开微软官方下载页；安装 Evergreen Runtime 后重新双击一键修复权限.bat。'; Doc = '第 4.3 节' } }
        'E04' { return [pscustomobject]@{ Code = 'E04'; Title = '与资源管理器权限层不同'; Why = 'SkyPond 和 explorer 不在同一完整性级别，壁纸无法挂到 WorkerW 桌面层。'; Action = '脚本已尝试改用资源管理器或管理员权限启动；仍失败时，按文档 4.4 改用标准用户、恢复 UAC 或更换启动父进程。'; Doc = '第 4.4 节' } }
        'E05' { return [pscustomobject]@{ Code = 'E05'; Title = '找不到桌面层'; Why = '程序没有找到 Progman/WorkerW，可能是 explorer 未运行、桌面被第三方桌面替换，或系统外壳异常。'; Action = '先注销再登录；确认没有第三方桌面工具接管壁纸；仍失败时把反馈包发来。'; Doc = '第 4.5 节' } }
        'E06' { return [pscustomobject]@{ Code = 'E06'; Title = '兼容性启动标记未清除'; Why = 'HKCU/HKLM 的 AppCompatFlags\Layers 仍有 SkyPond 的 RUNASADMIN，程序被强制提权。'; Action = '脚本已清除能改的部分；HKLM 需要管理员权限。右键 exe → 属性 → 兼容性，取消“以管理员身份运行”，或按文档 4.6 清理。'; Doc = '第 4.6 节' } }
        'E07' { return [pscustomobject]@{ Code = 'E07'; Title = 'SkyPond 已经在运行'; Why = '旧实例还在，新的启动可能只是激活旧实例，无法验证修复是否生效。'; Action = '右键任务栏锦鲤图标 → 退出半亩方塘，或结束 SkyPond 进程；再双击一键修复权限.bat。'; Doc = '第 4.7 节' } }
        'E08' { return [pscustomobject]@{ Code = 'E08'; Title = '启动后没有挂上壁纸'; Why = '程序已经启动，但等待时间内没有看到“壁纸已挂载”；可能是桌面层、WebView2 或显卡环境问题。'; Action = '右键锦鲤图标 → 诊断日志…，导出反馈包；按文档 4.8 检查桌面层和 WebView2。'; Doc = '第 4.8 节' } }
        'E09' { return [pscustomobject]@{ Code = 'E09'; Title = '启动失败/异常退出'; Why = '程序没有正常开始挂载，日志里没有可识别的成功记录。'; Action = '把反馈包发来；按文档 4.9 先看 error.log 最后一段。'; Doc = '第 4.9 节' } }
        default { return [pscustomobject]@{ Code = 'E09'; Title = '启动失败/异常退出'; Why = '未归类的启动失败。'; Action = '把反馈包发来；按文档 4.9 处理。'; Doc = '第 4.9 节' } }
    }
}

function Read-NewLog([long]$Offset) {
    if (-not (Test-Path -LiteralPath $AppLog)) { return '' }
    try {
        $bytes = [IO.File]::ReadAllBytes($AppLog)
        if ($bytes.Length -le $Offset) { return '' }
        $start = [int][Math]::Min($Offset, $bytes.Length)
        return [Text.Encoding]::UTF8.GetString($bytes, $start, $bytes.Length - $start)
    } catch { return '' }
}

function Find-NewProcess([datetime]$Since) {
    try {
        $processes = Get-Process -Name SkyPond -ErrorAction SilentlyContinue | Where-Object {
            try { $_.StartTime -ge $Since.AddSeconds(-1) } catch { $false }
        } | Sort-Object StartTime -Descending
        return ($processes | Select-Object -First 1)
    } catch { return $null }
}

function Start-App {
    if ($NoLaunch) { return $null }
    $launchAt = Get-Date
    if ((Test-IsElevated) -and ((Get-UacState).EnableLUA -eq 1) -and ((Get-UacState).ConsentPromptBehaviorAdmin -ne 0)) {
        Write-Host '  当前脚本是管理员权限，正在通过资源管理器启动 SkyPond（请求普通权限）…' -ForegroundColor Cyan
        Start-Process -FilePath (Join-Path $env:WINDIR 'explorer.exe') -ArgumentList ('"{0}"' -f $Exe) | Out-Null
        Start-Sleep -Milliseconds 700
        return [pscustomobject]@{ Process = (Find-NewProcess $launchAt); Method = 'explorer' }
    }
    Write-Host '  正在按当前用户权限启动 SkyPond…' -ForegroundColor Cyan
    $process = Start-Process -FilePath $Exe -WorkingDirectory $ScriptDir -PassThru
    return [pscustomobject]@{ Process = $process; Method = 'direct' }
}

function Start-AppElevated {
    if ($NoLaunch) { return $null }
    try {
        Write-Host '  检测到资源管理器是管理员、SkyPond 是普通权限；正在请求管理员权限启动 SkyPond…' -ForegroundColor Yellow
        $process = Start-Process -FilePath $Exe -WorkingDirectory $ScriptDir -Verb RunAs -PassThru
        return [pscustomobject]@{ Process = $process; Method = 'elevated' }
    } catch {
        Write-Log ("管理员启动被取消/失败: {0}" -f $_.Exception.Message)
        return [pscustomobject]@{ Process = $null; Method = 'elevated-cancelled' }
    }
}

function Wait-StartResult($Launch, [long]$Offset) {
    $deadline = (Get-Date).AddSeconds(18)
    $sawLog = $false
    while ((Get-Date) -lt $deadline) {
        Start-Sleep -Milliseconds 600
        $new = Read-NewLog $Offset
        if (-not [string]::IsNullOrWhiteSpace($new)) { $sawLog = $true }

        if ($new -match '已拒绝启动：进程与资源管理器不在同一权限层') {
            return [pscustomobject]@{ Status = 'Failure'; Code = 'E04'; Detail = '日志：进程与资源管理器不在同一权限层'; NewLog = $new }
        }
        if ($new -match '已拒绝启动：缺少 web') {
            return [pscustomobject]@{ Status = 'Failure'; Code = 'E02'; Detail = '日志：缺少 web\index.html'; NewLog = $new }
        }
        if ($new -match 'WebView2 运行时不可用') {
            return [pscustomobject]@{ Status = 'Failure'; Code = 'E03'; Detail = '日志：WebView2 运行时不可用'; NewLog = $new }
        }
        if ($new -match '找不到桌面层') {
            return [pscustomobject]@{ Status = 'Failure'; Code = 'E05'; Detail = '日志：找不到桌面层'; NewLog = $new }
        }
        if ($new -match '有 \d+ 块屏幕未能挂载') {
            return [pscustomobject]@{ Status = 'Failure'; Code = 'E08'; Detail = '日志：有屏幕未能挂载'; NewLog = $new }
        }
        if ($new -match '启动失败') {
            return [pscustomobject]@{ Status = 'Failure'; Code = 'E09'; Detail = '日志：启动失败'; NewLog = $new }
        }
        if ($new -match '壁纸已挂载') {
            return [pscustomobject]@{ Status = 'Success'; Code = 'OK'; Detail = '日志：壁纸已挂载'; NewLog = $new }
        }

        $process = $Launch.Process
        if ($null -eq $process -or $process.HasExited) {
            $found = Find-NewProcess ((Get-Date).AddSeconds(-20))
            if ($null -ne $found) { $process = $found; $Launch.Process = $found }
        }
        if ($null -ne $process -and $process.HasExited -and -not $sawLog) {
            return [pscustomobject]@{ Status = 'Failure'; Code = 'E09'; Detail = 'SkyPond 已退出，日志没有成功记录'; NewLog = $new }
        }
    }
    return [pscustomobject]@{ Status = 'Failure'; Code = 'E08'; Detail = '等待 18 秒仍未看到壁纸挂载记录'; NewLog = (Read-NewLog $Offset) }
}

function New-FeedbackPackage([string]$Code, [string]$Detail) {
    try {
        if (-not (Test-Path -LiteralPath $LogDir)) { New-Item -ItemType Directory -Path $LogDir -Force | Out-Null }
        $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
        $zip = Join-Path $LogDir ("SkyPond-反馈日志-{0}.zip" -f $stamp)
        $temp = Join-Path ([IO.Path]::GetTempPath()) ("skypond-feedback-" + [guid]::NewGuid().ToString('N'))
        New-Item -ItemType Directory -Path $temp -Force | Out-Null
        foreach ($file in @($AppLog, $ScriptLog)) {
            if (Test-Path -LiteralPath $file) { Copy-Item -LiteralPath $file -Destination $temp -Force }
        }
        $version = Get-AppVersion
        $sid = Get-CurrentSid
        $uac = Get-UacState
        $diag = @(
            'SkyPond 反馈日志',
            ('时间：' + (Get-Date -Format 'yyyy-MM-dd HH:mm:ss')),
            ('错误代码：' + $Code),
            ('原因：' + $Detail),
            ('程序：' + $Exe),
            ('版本：' + $(if ($null -eq $version) { '未知' } else { $version.ToString() })),
            ('账户：' + $env:USERDOMAIN + '\' + $env:USERNAME),
            ('账户 SID：' + $sid),
            ('账户类型：' + $(if ($sid -match '-500$') { '内置/域 Administrator' } else { '普通账户' })),
            ('当前脚本权限：' + $(if (Test-IsElevated) { '管理员（High）' } else { '普通（Medium）' })),
            ('UAC：EnableLUA=' + $uac.EnableLUA + ', ConsentPromptBehaviorAdmin=' + $uac.ConsentPromptBehaviorAdmin + ', FilterAdministratorToken=' + $uac.FilterAdministratorToken),
            ('web\index.html：' + $(if (Test-Path -LiteralPath (Join-Path $ScriptDir 'web\index.html')) { '存在' } else { '缺失' })),
            ('兼容性标记：' + $(if ((Get-CompatFlags).Count -eq 0) { '无' } else { '仍有 SkyPond 标记' }))
        ) -join "`r`n"
        [IO.File]::WriteAllText((Join-Path $temp 'diagnostic.txt'), $diag + "`r`n", (New-Object Text.UTF8Encoding($false)))
        Compress-Archive -Path (Join-Path $temp '*') -DestinationPath $zip -Force
        Remove-Item -LiteralPath $temp -Recurse -Force -ErrorAction SilentlyContinue
        return $zip
    } catch {
        Write-Log ("生成反馈包失败: {0}" -f $_.Exception.Message)
        return $null
    }
}

function Show-Failure([string]$Code, [string]$Detail) {
    $info = Get-ErrorInfo $Code
    Write-Host ''
    Write-Host ("[未修复] {0} {1}" -f $info.Code, $info.Title) -ForegroundColor Red
    Write-Host ("原因：{0}" -f $info.Why) -ForegroundColor Yellow
    Write-Host ("处理：{0}" -f $info.Action) -ForegroundColor Yellow
    Write-Host ("对应文档：{0}，{1}" -f (Split-Path -Leaf $Doc), $info.Doc) -ForegroundColor Cyan
    if ($Detail) { Write-Host ("本次记录：{0}" -f $Detail) -ForegroundColor DarkGray }
    Write-Host ("日志：{0}" -f $AppLog) -ForegroundColor DarkGray
    $feedback = New-FeedbackPackage $info.Code $Detail
    if ($feedback) { Write-Host ("反馈包：{0}" -f $feedback) -ForegroundColor Cyan }
    if (Test-Path -LiteralPath $Doc) { Write-Host ("文档：{0}" -f $Doc) -ForegroundColor DarkGray }
    Write-Log ("FAIL {0}: {1}" -f $info.Code, $Detail)
}

function Show-Diagnosis {
    $version = Get-AppVersion
    $flags = Get-CompatFlags
    $sid = Get-CurrentSid
    $uac = Get-UacState
    Write-Host ''
    Write-Host '================ SkyPond 权限诊断 ================' -ForegroundColor Cyan
    Write-Host ("程序：{0}" -f $Exe)
    Write-Host ("版本：{0}" -f $(if ($null -eq $version) { '无法读取' } else { $version.ToString() }))
    Write-Host ("账户：{0}\{1}（{2}）" -f $env:USERDOMAIN, $env:USERNAME, $(if ($sid -match '-500$') { '内置/域 Administrator' } else { '普通账户' }))
    Write-Host ("当前脚本权限：{0}" -f $(if (Test-IsElevated) { '管理员（High）' } else { '普通（Medium）' }))
    Write-Host ("UAC：EnableLUA={0}, ConsentPromptBehaviorAdmin={1}, FilterAdministratorToken={2}" -f $uac.EnableLUA, $uac.ConsentPromptBehaviorAdmin, $uac.FilterAdministratorToken)
    Write-Host ("web\index.html：{0}" -f $(if (Test-Path -LiteralPath (Join-Path $ScriptDir 'web\index.html')) { '存在' } else { '缺失' }))
    Write-Host ("WebView2：{0}" -f (Test-WebView2Runtime))
    if ($flags.Count -eq 0) {
        Write-Host '兼容性标记：无' -ForegroundColor Green
    } else {
        Write-Host '兼容性标记：' -ForegroundColor Yellow
        foreach ($flag in $flags) { Write-Host ("  [{0}] {1} = {2}" -f $flag.Hive, $flag.Name, $flag.Value) }
    }
    if (Test-Path -LiteralPath $AppLog) {
        Write-Host '最近日志：' -ForegroundColor Cyan
        try { Get-Content -LiteralPath $AppLog -Tail 10 -Encoding UTF8 | ForEach-Object { Write-Host ('  ' + $_) } } catch { }
    } else {
        Write-Host ("没有找到应用日志：{0}" -f $AppLog) -ForegroundColor DarkYellow
    }
    Write-Host '==================================================' -ForegroundColor Cyan
}

function Wait-And-Exit {
    if ($NoPause) { return }
    Write-Host ''
    Read-Host '按回车关闭窗口'
}

function Invoke-FixUac {
    if (-not (Test-IsElevated)) {
        Write-Host '恢复 UAC 需要管理员授权，正在打开系统授权窗口…' -ForegroundColor Cyan
        Start-Process -FilePath 'powershell.exe' -Verb RunAs -ArgumentList @(
            '-NoProfile', '-ExecutionPolicy', 'Bypass',
            '-File', ('"{0}"' -f $PSCommandPath),
            '-Action', 'FixUAC', '-Elevated'
        )
        return
    }
    $key = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System'
    $before = Get-UacState
    $sid = Get-CurrentSid
    $isBuiltinAdmin = $sid -match '-500$'
    if (-not (Test-Path -LiteralPath $LogDir)) { New-Item -ItemType Directory -Path $LogDir -Force | Out-Null }
    $backup = [ordered]@{
        time = (Get-Date -Format 'yyyy-MM-dd HH:mm:ss')
        account = ("{0}\{1}" -f $env:USERDOMAIN, $env:USERNAME)
        before = $before
        after = [ordered]@{
            EnableLUA = 1
            ConsentPromptBehaviorAdmin = 5
            FilterAdministratorToken = $(if ($isBuiltinAdmin) { 1 } else { $before.FilterAdministratorToken })
        }
    }
    [IO.File]::WriteAllText($BackupPath, ($backup | ConvertTo-Json -Depth 5), (New-Object Text.UTF8Encoding($false)))
    New-ItemProperty -LiteralPath $key -Name 'EnableLUA' -Value 1 -PropertyType DWord -Force | Out-Null
    New-ItemProperty -LiteralPath $key -Name 'ConsentPromptBehaviorAdmin' -Value 5 -PropertyType DWord -Force | Out-Null
    if ($isBuiltinAdmin) { New-ItemProperty -LiteralPath $key -Name 'FilterAdministratorToken' -Value 1 -PropertyType DWord -Force | Out-Null }
    $after = Get-UacState
    Write-Host '已写入 UAC 设置：' -ForegroundColor Green
    Write-Host ("  EnableLUA: {0} → {1}" -f $before.EnableLUA, $after.EnableLUA)
    Write-Host ("  ConsentPromptBehaviorAdmin: {0} → {1}" -f $before.ConsentPromptBehaviorAdmin, $after.ConsentPromptBehaviorAdmin)
    Write-Host ("  FilterAdministratorToken: {0} → {1}" -f $before.FilterAdministratorToken, $after.FilterAdministratorToken)
    Write-Host ("原值已备份到：{0}" -f $BackupPath) -ForegroundColor Cyan
    Write-Host '需要重启或注销后重新登录才生效。' -ForegroundColor Yellow
    $answer = Read-Host '输入 R 立即重启；直接回车则稍后手动重启'
    if ($answer -eq 'R' -or $answer -eq 'r') { Restart-Computer -Force }
}

try { $Host.UI.RawUI.WindowTitle = 'SkyPond 一键修复权限' } catch { }

switch ($Action) {
    'Diagnose' {
        Show-Diagnosis
        Wait-And-Exit
        exit 0
    }
    'FixFlags' {
        $result = Remove-CompatFlags
        Write-Host ("完成：删除 {0} 项。" -f $result.Removed) -ForegroundColor Green
        Wait-And-Exit
        exit $(if ($result.Failed.Count -gt 0) { 1 } else { 0 })
    }
    'FixUAC' {
        Invoke-FixUac
        if (Test-IsElevated) { Wait-And-Exit }
        exit 0
    }
    'OpenUsers' {
        Start-Process 'ms-settings:otherusers'
        exit 0
    }
    'Auto' {
        Write-Host ''
        Write-Host 'SkyPond 一键修复权限' -ForegroundColor Cyan
        Write-Host '先自动修；修不了给出 E01–E09 代码、原因和文档位置。' -ForegroundColor DarkGray
        Write-Host ''

        if (-not (Test-Path -LiteralPath $Exe)) {
            Show-Failure 'E09' '找不到 SkyPond.exe'
            Wait-And-Exit
            exit 1
        }

        Write-Host '第 1 步：检查包和运行环境' -ForegroundColor Cyan
        $version = Get-AppVersion
        if ($null -eq $version -or $version -lt $RequiredVersion -or (Test-Path -LiteralPath (Join-Path $ScriptDir '0-点我启动.bat'))) {
            Show-Failure 'E01' ("当前版本：{0}" -f $(if ($null -eq $version) { '无法读取' } else { $version.ToString() }))
            Wait-And-Exit
            exit 1
        }
        Write-Host ("  [通过] 版本 {0}" -f $version.ToString()) -ForegroundColor Green

        if (-not (Test-Path -LiteralPath (Join-Path $ScriptDir 'web\index.html'))) {
            Show-Failure 'E02' '缺少 web\index.html'
            Wait-And-Exit
            exit 1
        }
        Write-Host '  [通过] web 目录完整' -ForegroundColor Green

        $webview = Test-WebView2Runtime
        if ($webview -eq 'missing') {
            try { Start-Process 'https://developer.microsoft.com/microsoft-edge/webview2/' } catch { }
            Show-Failure 'E03' 'WebView2 运行时不可用'
            Wait-And-Exit
            exit 1
        }
        Write-Host ("  [通过] WebView2：{0}" -f $(if ($webview -eq 'ok') { '已安装' } else { '未能预检，交由程序判断' })) -ForegroundColor Green

        if (Get-Process -Name SkyPond -ErrorAction SilentlyContinue) {
            Show-Failure 'E07' '检测到 SkyPond 进程已在运行'
            Wait-And-Exit
            exit 1
        }

        Write-Host ''
        Write-Host '第 2 步：自动清理启动标记' -ForegroundColor Cyan
        $flagResult = Remove-CompatFlags
        if ($flagResult.Removed -eq 0 -and $flagResult.Failed.Count -eq 0) {
            Write-Host '  [通过] 没有发现 RUNASADMIN 标记。' -ForegroundColor Green
        }
        $remaining = Get-CompatFlags
        if ($remaining.Count -gt 0) {
            Show-Failure 'E06' '清理后仍有兼容性标记'
            Wait-And-Exit
            exit 1
        }

        if ($NoLaunch) {
            Write-Host ''
            Write-Host '已按 -NoLaunch 跳过启动；检查和自动清理已完成。' -ForegroundColor Green
            Write-Log 'Auto -NoLaunch complete'
            Wait-And-Exit
            exit 0
        }

        Write-Host ''
        Write-Host '第 3 步：启动并验证壁纸' -ForegroundColor Cyan
        $offset = 0
        if (Test-Path -LiteralPath $AppLog) { try { $offset = (Get-Item -LiteralPath $AppLog).Length } catch { } }
        $launch = Start-App
        $result = Wait-StartResult $launch $offset

        if ($result.Status -eq 'Failure' -and $result.Code -eq 'E04' -and -not (Test-IsElevated)) {
            # 当前脚本是普通权限，说明 SkyPond 也是普通权限；E04 只可能是资源管理器在管理员层。
            # 这是少见但可自动补的一步：请求管理员权限再试一次。
            $launch = Start-AppElevated
            if ($null -ne $launch.Process -or $launch.Method -eq 'elevated') {
                $offset = 0
                if (Test-Path -LiteralPath $AppLog) { try { $offset = (Get-Item -LiteralPath $AppLog).Length } catch { } }
                $result = Wait-StartResult $launch $offset
            }
        }

        if ($result.Status -eq 'Success') {
            Write-Host ''
            Write-Host '  [成功] 壁纸已挂载，修复完成。' -ForegroundColor Green
            Write-Host '  若桌面已经出现池塘，可以直接关闭本窗口。' -ForegroundColor DarkGray
            Write-Log 'Auto success: wallpaper mounted'
            Wait-And-Exit
            exit 0
        }

        Show-Failure $result.Code $result.Detail
        Wait-And-Exit
        exit 1
    }
}
