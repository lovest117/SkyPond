const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const pondApp = fs.readFileSync(path.join(root, 'native', 'windows', 'PondApp.cs'), 'utf8');
const diagnostics = fs.readFileSync(path.join(root, 'native', 'windows', 'Diagnostics.cs'), 'utf8');

// 说明：Windows 原生层是 C#（net48），本仓库的 node:test 跑不到它。这里用一份与 C# 纯函数逐行同构的
// Node 实现做「可执行规格」，覆盖批准字节编解码、Run 值路径提取/有效性映射、三态判定与 F2 兜底分类；
// 同时用源码断言锁定 C# 侧 F1–F4 的关键结构（常量、写入、容错、诊断段），防止两边漂移。

// ---- 与 Startup.DecodeApproval 同构：StartupApproved 首 4 字节为小端标志，2=启用、3=禁用 ----
function decodeApproval(bytes) {
  if (!bytes || bytes.length < 1) return 'none';
  let flags = bytes.length >= 4
    ? (bytes[0] | (bytes[1] << 8) | (bytes[2] << 16) | (bytes[3] << 24)) >>> 0
    : bytes[0];
  if (flags === 3) return 'disabled';
  if (flags === 2) return 'enabled';
  return 'unknown';
}
const ENABLED_BYTES = [0x02, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00];
const DISABLED_BYTES = [0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00];

// ---- 与 Startup.ExtractExePath 同构：去引号取路径，无引号取首个空白前 token ----
function extractExePath(command) {
  if (!command || !command.trim()) return null;
  const s = command.trim();
  if (s.startsWith('"')) {
    const end = s.indexOf('"', 1);
    if (end > 1) return s.slice(1, end);
  }
  const sp = Math.min(...[' ', '\t'].map(c => s.indexOf(c)).filter(i => i >= 0));
  return Number.isFinite(sp) ? s.slice(0, sp) : s;
}
// 路径有效性映射：existsSet 模拟 File.Exists（测试不碰真实文件系统）。
function targetExists(command, existsSet) {
  const p = extractExePath(command);
  return !!p && existsSet.has(p);
}
// ---- 与 Startup.ReadState 同构：Run 无值=未注册；有值且批准为 3=被系统禁用；其余=已启用 ----
function readState(runCommand, approvalBytes) {
  if (!runCommand) return 'unregistered';
  return decodeApproval(approvalBytes) === 'disabled' ? 'disabled-by-system' : 'enabled';
}
// ---- 与 CheckStartupHealth 的判定同构：F2 只分类、不删除 ----
function classifyIssues(snap) {
  const issues = [];
  if (snap.oldNamePresent) issues.push('old-name-residue');
  if (snap.runPresent && !snap.runTargetExists) issues.push('stale-target');
  return issues;
}

// ---- F5 与 Startup.IsPlausibleExePath 同构：只做字符串层面的 exe 路径有效性判断（不碰文件系统）----
function isPlausibleExePath(path) {
  if (path == null || !String(path).trim()) return false;
  const p = String(path).trim();
  if (p.length < 4) return false;
  // 对应 .NET Path.GetInvalidPathChars：双引号、尖括号、竖线与 ASCII 控制符（反斜杠/冒号合法）。
  if (/["<>|\u0000-\u001f]/.test(p)) return false;
  if (!/\.exe$/i.test(p)) return false;
  // 对应 Path.IsPathRooted：Windows 盘符路径 C:\ 或 UNC \\server\share。
  const rooted = /^[a-zA-Z]:[\\/]/.test(p) || p.startsWith('\\\\');
  return rooted;
}
// ---- F5 与 Startup.ShouldRepairRunPath 同构：值非空 + 旧目标不存在 + 当前 exe 有效，三者同时成立才自愈 ----
function shouldRepairRunPath(runCommand, targetExists, currentExists) {
  if (runCommand == null || !String(runCommand).trim()) return false;
  if (targetExists) return false;
  if (!currentExists) return false;
  return true;
}

test('StartupApproved 批准字节：启用 02 / 禁用 03 的 12 字节编解码与任务书一致', () => {
  assert.deepEqual(ENABLED_BYTES, [2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(DISABLED_BYTES, [3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(decodeApproval(ENABLED_BYTES), 'enabled');
  assert.equal(decodeApproval(DISABLED_BYTES), 'disabled');
  assert.equal(decodeApproval([2, 0, 0, 0]), 'enabled');
  assert.equal(decodeApproval([3, 0, 0, 0]), 'disabled');
  assert.equal(decodeApproval(null), 'none');
  assert.equal(decodeApproval([]), 'none');
  assert.equal(decodeApproval([9, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), 'unknown');
});

test('Run 值路径提取：带引号绝对路径、带参数、无引号、空值都正确', () => {
  assert.equal(extractExePath('"C:\\Program Files\\SkyPond\\SkyPond.exe"'), 'C:\\Program Files\\SkyPond\\SkyPond.exe');
  assert.equal(extractExePath('"C:\\Program Files\\SkyPond\\SkyPond.exe" --wallpaper'), 'C:\\Program Files\\SkyPond\\SkyPond.exe');
  assert.equal(extractExePath('C:\\Tools\\SkyPond.exe'), 'C:\\Tools\\SkyPond.exe');
  assert.equal(extractExePath('  "D:\\a b\\SkyPond.exe"  '), 'D:\\a b\\SkyPond.exe');
  assert.equal(extractExePath(''), null);
  assert.equal(extractExePath(null), null);
});

test('路径有效性判定映射：目标存在/缺失正确，且只看提取出的 exe 路径', () => {
  const exists = new Set(['C:\\Program Files\\SkyPond\\SkyPond.exe']);
  assert.equal(targetExists('"C:\\Program Files\\SkyPond\\SkyPond.exe"', exists), true);
  assert.equal(targetExists('"C:\\Old\\SkyPond.exe"', exists), false);
  assert.equal(targetExists(null, exists), false);
});

test('IsStartup 三态：未注册 / 已启用 / 被系统禁用（批准状态参与判定）', () => {
  assert.equal(readState(null, null), 'unregistered');
  assert.equal(readState('', ENABLED_BYTES), 'unregistered');
  // Run 有值但无批准记录：Windows 默认视为启用。
  assert.equal(readState('"C:\\SkyPond.exe"', null), 'enabled');
  assert.equal(readState('"C:\\SkyPond.exe"', ENABLED_BYTES), 'enabled');
  assert.equal(readState('"C:\\SkyPond.exe"', [9, 0, 0, 0]), 'enabled');
  // 只有明确 03 才是被任务管理器禁用。
  assert.equal(readState('"C:\\SkyPond.exe"', DISABLED_BYTES), 'disabled-by-system');
});

test('F2 兜底分类：旧值名残留与失效目标分别识别，健康状态无问题', () => {
  assert.deepEqual(classifyIssues({ oldNamePresent: true, runPresent: true, runTargetExists: true }), ['old-name-residue']);
  assert.deepEqual(classifyIssues({ oldNamePresent: false, runPresent: true, runTargetExists: false }), ['stale-target']);
  assert.deepEqual(classifyIssues({ oldNamePresent: true, runPresent: true, runTargetExists: false }),
    ['old-name-residue', 'stale-target']);
  assert.deepEqual(classifyIssues({ oldNamePresent: false, runPresent: true, runTargetExists: true }), []);
  assert.deepEqual(classifyIssues({ oldNamePresent: false, runPresent: false }), []);
});

test('F1 源码：开启写 Run + StartupApproved 启用字节，关闭清两处，IsStartup 为三态枚举', () => {
  assert.ok(/ApprovedRunKey\s*=\s*@"Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run"/.test(pondApp),
    '应定义 StartupApproved\\Run 键');
  assert.ok(/EnabledBytes\s*=\s*\{[^}]*0x02[^}]*\}/.test(pondApp), '应定义 0x02 启用字节数组');
  const enabledArr = pondApp.match(/EnabledBytes\s*=\s*\{([^}]*)\}/)[1];
  assert.equal((enabledArr.match(/0x02/g) || []).length, 1);
  assert.equal((enabledArr.match(/0x00/g) || []).length, 11, '启用字节应为 1 个 02 + 11 个 00（12 字节）');
  assert.ok(/public static void Enable\(\)[\s\S]*?SetValue\(PondApp\.RunName, "\\"" \+ Application\.ExecutablePath \+ "\\"", RegistryValueKind\.String\)/.test(pondApp),
    'Enable 应写带引号绝对路径、无参数的 Run 值');
  assert.ok(/public static void Enable\(\)[\s\S]*?SetValue\(PondApp\.RunName, EnabledBytes, RegistryValueKind\.Binary\)/.test(pondApp),
    'Enable 应同时写 StartupApproved 启用二进制');
  assert.ok(/public static void Disable\(\)[\s\S]*?DeleteValue\(PondApp\.RunName, false\)/.test(pondApp), 'Disable 应删 Run 值');
  assert.ok(/public static void Disable\(\)[\s\S]*?DeleteValue\(PondApp\.RunName, false\)/.test(pondApp), 'Disable 应删批准值');
  assert.ok(/enum StartupState \{ Unregistered, Enabled, DisabledBySystem \}/.test(pondApp), '应有三态枚举');
  assert.ok(/private static StartupState IsStartup\(\) => Startup\.ReadState\(\)/.test(pondApp), 'IsStartup 应返回三态');
  assert.ok(/item\.Checked = state == StartupState\.Enabled/.test(pondApp), '托盘勾选只在真正 Enabled 时为真');
  assert.ok(/已被 Windows 启动项管理禁用/.test(pondApp), '被禁用时菜单项要有能看懂的文案');
});

test('F2 源码：检出 BichiKoiPond 旧值名/失效路径只记录+气泡，严禁静默删除', () => {
  assert.ok(/OldRunName\s*=\s*"BichiKoiPond"/.test(pondApp), '应保留旧值名常量 BichiKoiPond');
  assert.ok(/void CheckStartupHealth\(\)/.test(pondApp), '应有启动健康检查');
  assert.ok(/snap\.OldNamePresent \|\| \(snap\.RunPresent && !snap\.RunTargetExists\)/.test(pondApp),
    '应检出旧值名或 Run 目标不存在');
  assert.ok(/tray\.ShowBalloonTip/.test(pondApp), '检出问题应弹托盘气泡');
  // 关键红线：不得删除旧值名（只允许删当前 RunName=SkyPond）。
  assert.ok(!/DeleteValue\(PondApp\.OldRunName/.test(pondApp), '严禁静默删除 BichiKoiPond 旧值');
  assert.ok(!/DeleteValue\(OldRunName/.test(pondApp), '严禁以任何形式删除旧值名');
});

test('F3 源码：SetStartup 整体 try/catch，只记类型名+Message 并弹气泡，不把异常对象写进日志', () => {
  const m = pondApp.match(/private void SetStartup\(bool on\)\s*\{([\s\S]*?)\n        \}/);
  assert.ok(m, '找不到 SetStartup 方法体');
  const body = m[1];
  assert.ok(/try\s*\{/.test(body) && /catch \(Exception ex\)/.test(body), 'SetStartup 应整体 try/catch');
  assert.ok(/ex\.GetType\(\)\.Name/.test(body) && /ex\.Message/.test(body), 'catch 只记录异常类型名与 Message');
  assert.ok(/tray\.ShowBalloonTip/.test(body), '失败应弹托盘气泡');
  assert.ok(!/Diagnostics\.Write\([^)]*ex\)/.test(body), '不得把完整异常对象（含堆栈/路径）写进日志');
});

test('F4 源码：EnvironmentReport 增加自启段，覆盖 Run/批准状态/启动文件夹/计划任务', () => {
  assert.ok(/AppendStartupReport\(sb\)/.test(diagnostics), 'EnvironmentReport 应调用 AppendStartupReport');
  const m = diagnostics.match(/private static void AppendStartupReport\(StringBuilder sb\)\s*\{([\s\S]*?)\n        \}/);
  assert.ok(m, '找不到 AppendStartupReport');
  // C# 普通字符串里的反斜杠在源码中是双写（Run\\SkyPond），这里把连续反斜杠归一化成单个 / 再比对，避免转义计数歧义。
  const norm = s => s.replace(/\\+/g, '/');
  const body = norm(m[1]);
  for (const token of ['Run/SkyPond', 'Run/BichiKoiPond', 'StartupApproved/Run', 'StartupApproved/StartupFolder',
    '用户启动文件夹', '公共启动文件夹', '相关计划任务', '目标存在']) {
    assert.ok(body.includes(token), `自启诊断段应包含「${token}」`);
  }
  // 数据来源 Snapshot 应真正读取这些位置。
  assert.ok(/ApprovedFolderKey/.test(pondApp), '应读取 StartupApproved\\StartupFolder');
  assert.ok(/SpecialFolder\.Startup/.test(pondApp), '应读取用户启动文件夹');
  assert.ok(/SpecialFolder\.CommonStartup/.test(pondApp), '应读取公共启动文件夹');
  assert.ok(/schtasks\.exe/.test(pondApp), '应只读查询计划任务');
});

test('F5 纯函数：exe 路径字符串有效性（不碰文件系统）', () => {
  assert.equal(isPlausibleExePath('C:\\Apps\\SkyPond.exe'), true);
  assert.equal(isPlausibleExePath('D:\\a b\\SkyPond.exe'), true, '路径含空格应有效');
  assert.equal(isPlausibleExePath('\\\\server\\share\\SkyPond.exe'), true, 'UNC 路径应有效');
  assert.equal(isPlausibleExePath('C:\\Apps\\SkyPond.EXE'), true, '扩展名大小写不敏感');
  assert.equal(isPlausibleExePath('C:\\Apps\\note.txt'), false, '非 exe 无效');
  assert.equal(isPlausibleExePath('relative\\SkyPond.exe'), false, '相对路径无效');
  assert.equal(isPlausibleExePath('C:\\bad|name.exe'), false, '含非法路径字符 | 无效');
  assert.equal(isPlausibleExePath('a.exe'), false, '无盘符/非根路径无效');
  assert.equal(isPlausibleExePath(''), false);
  assert.equal(isPlausibleExePath('   '), false);
  assert.equal(isPlausibleExePath(null), false);
});

test('F5 判定表：值存在且旧目标失效、当前 exe 有效才自愈；其余一律不动', () => {
  // 朋友机器实证：Run 有 SkyPond 值、旧路径 File.Exists=false、当前 exe 有效 → 触发。
  assert.equal(shouldRepairRunPath('"C:\\Old\\SkyPond.exe"', false, true), true);
  // 旧目标仍存在：不动（避免覆盖正常启动项）。
  assert.equal(shouldRepairRunPath('"C:\\Ok\\SkyPond.exe"', true, true), false);
  // 当前进程路径也无效（异常环境）：不写，避免把 Run 改成另一个坏路径。
  assert.equal(shouldRepairRunPath('"C:\\Old\\SkyPond.exe"', false, false), false);
  // 没有值 / 空白值：不凭空创建（创建是 F1 Enable 的职责）。
  assert.equal(shouldRepairRunPath(null, false, true), false);
  assert.equal(shouldRepairRunPath('', false, true), false);
  assert.equal(shouldRepairRunPath('   ', false, true), false);
  // 旧目标存在时即使当前路径异常也不修。
  assert.equal(shouldRepairRunPath('"C:\\Ok\\SkyPond.exe"', true, false), false);
});

test('F5 源码：仅遍历自有值名、原地改写带引号当前路径、补批准字节、日志+气泡、失败走 F3、启动先自愈后体检', () => {
  // 纯判定函数与三个条件。
  assert.ok(/public static bool ShouldRepairRunPath\(string runCommand, bool targetExists, bool currentExists\)/.test(pondApp),
    '应有 ShouldRepairRunPath 纯判定');
  const dec = pondApp.match(/public static bool ShouldRepairRunPath[\s\S]*?\n        \}/)[0];
  assert.ok(/IsNullOrWhiteSpace\(runCommand\)/.test(dec), '值为空不触发');
  assert.ok(/if \(targetExists\) return false/.test(dec), '旧目标存在则不修');
  assert.ok(/if \(!currentExists\) return false/.test(dec), '当前 exe 无效则不修');
  // 路径字符串有效性纯函数存在。
  assert.ok(/public static bool IsPlausibleExePath\(string path\)/.test(pondApp), '应有 IsPlausibleExePath 纯函数');
  // 自愈只遍历两个自有值名，绝不枚举 Run 下所有值（避免触碰其他程序）。
  assert.ok(/string\[\] ourNames = \{ PondApp\.RunName, PondApp\.OldRunName \}/.test(pondApp),
    '只遍历 SkyPond 与 BichiKoiPond 两个自有值名');
  const repair = pondApp.match(/public static List<string> RepairStaleRunPaths\(\)[\s\S]*?\n        \}/)[0];
  assert.ok(repair, '应有 RepairStaleRunPaths');
  assert.ok(!/GetValueNames\(\)/.test(repair), '自愈不得枚举 Run 全部值名');
  assert.ok(/run\.SetValue\(name, "\\"" \+ currentExe \+ "\\"", RegistryValueKind\.String\)/.test(repair),
    '应把该值原地改写为带引号、无参数的当前 exe 绝对路径');
  assert.ok(/approved\.SetValue\(name, EnabledBytes, RegistryValueKind\.Binary\)/.test(repair),
    '应同步为该值名写 02 启用批准字节');
  assert.ok(/Diagnostics\.Write\("开机自启自愈/.test(repair), '应写 Diagnostics 日志（含原路径与新路径）');
  // 调用方：改写后调用一次 F1 Enable；成功轻气泡；失败 F3 日志+错误气泡。
  const caller = pondApp.match(/private void RepairStartupPath\(\)[\s\S]*?\n        \}/)[0];
  assert.ok(caller, '应有 RepairStartupPath 调用方');
  assert.ok(/Startup\.RepairStaleRunPaths\(\)/.test(caller), '调用自愈读写');
  assert.ok(/Startup\.Enable\(\)/.test(caller), '改写后应调用一次 F1 Enable 确保批准启用');
  assert.ok(/已自动修复/.test(caller), '成功应弹「已自动修复」轻量气泡');
  assert.ok(/catch \(Exception ex\)/.test(caller) && /tray\.ShowBalloonTip/.test(caller), '失败应 catch 并弹气泡');
  assert.ok(/开机自启自愈失败/.test(caller), '失败应写诊断日志');
  // 启动顺序：先自愈（成功后体检不再误报失效），再 F2 健康检查。
  assert.ok(/RepairStartupPath\(\);\s*\n\s*CheckStartupHealth\(\);/.test(pondApp),
    'Start 中应先 RepairStartupPath 再 CheckStartupHealth');
  // 红线：F5 是原地改写值，不是删除旧值名（F2 不删旧值的约束继续成立）。
  assert.ok(!/DeleteValue\(PondApp\.OldRunName/.test(pondApp), 'F5 不得删除 BichiKoiPond 旧值名');
});
