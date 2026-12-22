// 1.3.3（仅安卓）：互动方式三态（投喂 / 撩拨 / 落花）存档字段 + 壁纸点水分支 + 「互动壁纸」状态卡文案 + 原生接线守卫。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('vm');
const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const core = fs.readFileSync(path.join(root, 'core.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
const main = fs.readFileSync(path.join(root, 'android', 'java', 'panda/skypond/app/MainActivity.java'), 'utf8');
const pondWeb = fs.readFileSync(path.join(root, 'android', 'java', 'panda/skypond/app/PondWeb.java'), 'utf8');
const { sanitizeSave, normalizeInteract } = require('../core.js');

// 抽取 app.js 纯函数区（不碰 DOM）放 VM 跑。
function loadHelpers() {
  const m = app.match(/\/\/ ===== 安卓时间卡布局：纯函数区[\s\S]*?\/\/ ===== 纯函数区结束 =====/);
  assert.ok(m, '找不到纯函数区标记');
  return vm.runInNewContext('(function(){' + m[0] + '\nreturn {normalizeInteract,nextInteractMode,androidInteractView,interactHintText,pondTapAction,wallpaperStatusText,wallpaperButtonText,wallpaperEngineText,lockWallpaperStatusText,wallpaperCloseNoteText};})()', {});
}

test('sanitizeSave/normalizeInteract：三态保留；旧 watch 迁移为撩拨；缺省/非法值一律 feed', () => {
  const base = () => ({ fish: [{ name: '小满' }] });
  assert.equal(sanitizeSave(base()).interact, 'feed', '旧存档无 interact 字段应为 feed');
  for (const bad of ['watch2', 'WATCH', 'Watch', null, undefined, 1, 0, true, false, {}, [], ['feed'], ' feed ']) {
    assert.equal(sanitizeSave({ ...base(), interact: bad }).interact, 'feed', `非法值应回落 feed：${JSON.stringify(bad)}`);
  }
  assert.equal(sanitizeSave({ ...base(), interact: 'watch' }).interact, 'disturb', '旧 watch（观鱼）迁移为撩拨');
  assert.equal(sanitizeSave({ ...base(), interact: 'feed' }).interact, 'feed');
  assert.equal(sanitizeSave({ ...base(), interact: 'disturb' }).interact, 'disturb');
  assert.equal(sanitizeSave({ ...base(), interact: 'petal' }).interact, 'petal');
  assert.equal(normalizeInteract('watch'), 'disturb');
  assert.equal(normalizeInteract('disturb'), 'disturb');
  assert.equal(normalizeInteract('petal'), 'petal');
  assert.equal(normalizeInteract('anything'), 'feed');
});

test('三态循环：投喂 → 撩拨 → 落花 → 投喂；视图两字文案/图标/提示/aria 一致', () => {
  const h = loadHelpers();
  assert.deepEqual([h.nextInteractMode('feed'), h.nextInteractMode('disturb'), h.nextInteractMode('petal')], ['disturb', 'petal', 'feed']);
  const feed = h.androidInteractView('feed'), disturb = h.androidInteractView('disturb'), petal = h.androidInteractView('petal');
  assert.equal(feed.name, '投喂'); assert.equal(disturb.name, '撩拨'); assert.equal(petal.name, '落花');
  assert.equal(feed.iconId, 'feed'); assert.equal(disturb.iconId, 'ripple'); assert.equal(petal.iconId, 'petal');
  for (const v of [feed, disturb, petal]) { assert.equal(v.name.length, 2, '按钮文案两字'); assert.ok(v.aria && v.hint && v.desc); }
  assert.equal(h.interactHintText('feed'), '轻点水面，投下一点欢喜');
  assert.equal(h.interactHintText('disturb'), '轻点水面，惊起一池生灵');
  assert.equal(h.interactHintText('petal'), '轻点水面，落下一捧花瓣');
});

test('pondTap 分支：安卓三态分流；feed 未过密投喂、过密只涟漪；非安卓忽略 interact', () => {
  const h = loadHelpers();
  assert.equal(h.pondTapAction('feed', 10, true), 'feed');
  assert.equal(h.pondTapAction('feed', 160, true), 'feed', '边界 160 仍可投喂');
  assert.equal(h.pondTapAction('feed', 161, true), 'ripple', '超过 160 只起涟漪');
  assert.equal(h.pondTapAction('disturb', 0, true), 'disturb');
  assert.equal(h.pondTapAction('petal', 0, true), 'petal');
  assert.equal(h.pondTapAction('watch', 999, true), 'disturb', '旧 watch 迁移为撩拨，不再只惊不喂');
  // Windows/网页不读新字段：即使存档里写了 disturb/petal 也照旧按鱼食数量走投喂/涟漪。
  assert.equal(h.pondTapAction('petal', 10, false), 'feed');
  assert.equal(h.pondTapAction('disturb', 200, false), 'ripple');
  assert.equal(h.pondTapAction('feed', 10, false), 'feed');
  // 源码接线守卫：安卓走 pondTapAction 分流 + 月亮热区前置；桌面/网页点壁纸走 feedAt（按当前选中技能）。
  const tap = app.slice(app.indexOf('window.pondTap=(x,y)=>'), app.indexOf('// Wallpaper Engine web wallpaper lifecycle'));
  assert.ok(tap.includes('if(!androidHost)return feedAt(x,y);'), '桌面/网页 pondTap 必须按当前技能进入 feedAt');
  assert.ok(tap.includes('pondTapAction(interact,simulation.food.length,androidHost)'), '安卓分支保持 pondTapAction 分流');
  assert.ok(tap.includes('scene.moonHit(x,y)') && tap.includes('scene.scoopMoon()'), '夜间点到月/月影热区才捞月');
  assert.ok(tap.includes("action==='disturb'") && tap.includes("action==='petal'"), '撩拨/落花分支接线');
  assert.ok(!/food\.length<=160\)\{feedMode=true;feedAt/.test(tap), '不得保留旧的强行 feedMode=true 写法');
  assert.ok(tap.includes('simulation.scare'), '涟漪兜底分支要惊鱼');
});

test('「互动壁纸」卡两态文案：状态行 / 主按钮 / 引擎状态（未启用不显示 running）', () => {
  const h = loadHelpers();
  assert.equal(h.wallpaperStatusText(true), '桌面壁纸：半亩方塘（动态）');
  assert.equal(h.wallpaperStatusText(false), '桌面壁纸：其他壁纸（当前未启用互动壁纸）');
  assert.equal(h.wallpaperButtonText(true, false), '关闭互动壁纸');
  assert.equal(h.wallpaperButtonText(true, true), '关闭互动壁纸', '已启用时主按钮始终是关闭');
  assert.equal(h.wallpaperButtonText(false, false), '设为互动壁纸');
  assert.equal(h.wallpaperButtonText(false, true), '恢复桌面动态壁纸', '锁屏连带待恢复时保留恢复入口');
  // 过时的 running 文案：未启用一律不显示；已启用才展示且转义。
  assert.equal(h.wallpaperEngineText(false, 'running · 1260×2800 · Android 15'), '');
  assert.equal(h.wallpaperEngineText(false, ''), '');
  assert.equal(h.wallpaperEngineText(true, ''), '');
  assert.equal(h.wallpaperEngineText(true, 'running · 1260×2800'), '壁纸引擎：running · 1260×2800');
  assert.ok(!h.wallpaperEngineText(true, 'a<b>&c').includes('<'), '状态文本须转义 <');
});

test('设置面板源码守卫：互动方式三胶囊文案、说明小字、关闭说明、锁屏区块仍在', () => {
  assert.ok(app.includes('class="setting-row interact-block"'), '缺「互动方式」行');
  assert.ok(app.includes('INTERACT_MODES.map(pill)'), '三态胶囊由 INTERACT_MODES 渲染');
  assert.ok(app.includes("'投喂'") && app.includes("'撩拨'") && app.includes("'落花'"), '面板三态两字文案');
  assert.ok(!app.includes("pill('watch'"), '旧「观鱼」胶囊已移除');
  assert.ok(app.includes('关闭将打开系统壁纸页，选择系统自带壁纸即可；不会动锁屏的静态图'), '缺关闭说明小字');
  assert.ok(app.includes('${window.PondHost?wallpaperBlockHtml():\'\'}${androidHost&&window.PondHost?interactBlockHtml():\'\'}'), 'renderSettings 应渲染互动壁纸卡 + 互动方式行（仅安卓）');
  assert.ok(app.includes('${androidHost&&window.PondHost?lockscreenBlockHtml():\'\'}'), '锁屏区块不得丢失');
  assert.ok(!app.includes('手机动态壁纸'), '旧标题「手机动态壁纸」应已移除');
  // 样式：胶囊选中态 / 卡片 / 三小点存在。
  for (const sel of ['.interact-pill.selected', '.wp-status', '.wp-engine[hidden]', '.wallpaper-block', '.interact-dots']) assert.ok(css.includes(sel), `style.css 缺 ${sel}`);
});

test('同步链路：interact 随存档（仅安卓）写入、随 __pondSync 应用、底栏与面板共用同一字段', () => {
  assert.ok(app.includes('...(androidHost?{interact}:{desktopSkill,toggleSkill})'), 'persist 应仅安卓写入顶层 interact，桌面/网页写入 desktopSkill/toggleSkill');
  assert.ok(app.includes('androidHost?interact:[desktopSkill,toggleSkill]'), 'editSignature 应包含 interact（安卓）或桌面技能状态');
  assert.ok(/if\(newer\)\{rev=Number\(data\.rev\);if\(androidHost\)\{interact=normalizeInteract\(s\.interact\);feedMode=interact==='feed';syncInteractUI\(\);\}else\{/.test(app),
    'applyExternalSave 在较新存档到来时应同步 interact/feedMode 与桌面技能及 UI');
  assert.ok(/function setInteract\(mode\)\{if\(!androidHost\)return;/.test(app), 'setInteract 仅安卓生效');
  assert.ok(app.includes('setInteract(nextInteractMode(interact))'), '底栏按钮三态循环写回同一 interact 字段');
  const feedClick = app.slice(app.indexOf("$('#feed-button').addEventListener('click'"), app.indexOf('// 1.3.8 落花'));
  assert.ok(feedClick.includes("nextDesktopSkill(desktopSkill,toggleSkill,'toggle')") && app.includes("const next=toggle==='feed'?'disturb':'feed';"), '非安卓（Windows/网页）底栏按钮切换投喂↔撩拨与图标/文字');
  assert.ok(app.includes("if(skill==='petal')return {skill:toggle,toggle};"), '落花状态下点切换按钮应恢复对应投喂/撩拨模式');
  assert.ok(feedClick.includes('androidHaptic()') && feedClick.includes('toast('), '安卓切换带轻触感与 toast');
  assert.ok(/document\.querySelectorAll\('\[data-interact\]'\)\.forEach\(b=>b\.addEventListener\('click',/.test(app), '面板胶囊点击接线缺失');
  assert.ok(app.includes("window.__pondWallpaperRefresh=refreshWallpaperCard"), '缺 __pondWallpaperRefresh 全局刷新入口');
  assert.ok(app.includes('else if(typeof refreshWallpaperCard===\'function\')refreshWallpaperCard();'), 'visibilitychange 回前台应刷新卡片');
  assert.ok(core.includes('normalizeInteract'), 'core.js 应有 normalizeInteract');
});

test('原生接线：关闭互动壁纸走已验回退顺序落系统壁纸页；onResume 刷新卡片；轻触感桥接', () => {
  assert.ok(pondWeb.includes('public void openWallpaperSettings()'), 'PondWeb.Host 缺 openWallpaperSettings');
  const fn = pondWeb.match(/static void openSystemWallpaperPage\(Context context\) \{[\s\S]*?\n    \}/);
  assert.ok(fn, '缺 openSystemWallpaperPage');
  const body = fn[0];
  const i1 = body.indexOf('ACTION_LIVE_WALLPAPER_CHOOSER'), i2 = body.indexOf('Intent.ACTION_SET_WALLPAPER'), i3 = body.indexOf('ACTION_HOME_SETTINGS');
  assert.ok(i1 > 0 && i2 > i1 && i3 > i2, '回退顺序应为 动态壁纸选择器 → ACTION_SET_WALLPAPER → 系统设置首页');
  assert.ok(/public void openLockWallpaperSettings\(\) \{\s*MAIN\.post\(\(\) -> openSystemWallpaperPage\(context\)\);/.test(pondWeb), '锁屏引导入口应复用同一函数');
  assert.ok(main.includes('window.__pondWallpaperRefresh&&__pondWallpaperRefresh()'), 'MainActivity.onResume 应触发卡片刷新');
  // r11 真机抓到的竞态：从 vivo 预览页点「应用 → 桌面」回来第一次 onResume 时 getWallpaperInfo() 还是旧值 →
  // refreshWallpaperCard 必须立即刷一次后再延迟复核几次；焦点恢复（onWindowFocusChanged）也要触发刷新。
  const rf = app.match(/let wpCardTimers=\[\];\nfunction refreshWallpaperCard\(\)\{[\s\S]*?\n\}/);
  assert.ok(rf, '缺 refreshWallpaperCard');
  assert.ok(/applyWallpaperCard\(\);\s*wpCardTimers\.forEach\(clearTimeout\);\s*wpCardTimers=\[[\d,]+\]\.map\(ms=>setTimeout\(applyWallpaperCard,ms\)\)/.test(rf[0]),
    'refreshWallpaperCard 应先立即刷新再按延迟表复核（且清掉旧定时器）');
  const focus = main.match(/public void onWindowFocusChanged\(boolean hasFocus\) \{[\s\S]*?\n    \}/);
  assert.ok(focus && focus[0].includes('__pondWallpaperRefresh'), 'onWindowFocusChanged(true) 应触发卡片刷新');
  // 「设为互动壁纸」用既有 openWallpaperPicker（vivo 预览页）；「关闭互动壁纸」用 openWallpaperSettings。
  assert.ok(app.includes('if(PondHost.isWallpaperActive()){if(PondHost.openWallpaperSettings)PondHost.openWallpaperSettings();'), '主按钮已启用时应调 openWallpaperSettings');
  assert.ok(app.includes('else PondHost.setWallpaper();'), '未启用时主按钮应调 setWallpaper（openWallpaperPicker）');
  // 1.3.3 轻触感：原生桥接 haptic() 走 KEYBOARD_TAP（API 3 起兼容常量），主线程 post；Web 侧 androidHaptic 经 PondHost.haptic 调用并兜底 navigator.vibrate。
  assert.ok(/@JavascriptInterface\s+public void haptic\(\) \{[\s\S]*?performHapticFeedback\(android\.view\.HapticFeedbackConstants\.KEYBOARD_TAP\)/.test(pondWeb), 'Host 缺 haptic() 桥接（KEYBOARD_TAP 轻震）');
  assert.ok(app.includes('PondHost.haptic') && app.includes('navigator.vibrate'), 'Web 侧触感桥接 + vibrate 兜底接线');
});

test('第十一轮：vivo 应用范围提示文案 + 锁屏动态壁纸状态行/关闭说明（选「锁屏与桌面」后可感知）', () => {
  const h = loadHelpers();
  // 申请范围提示：一字不改进「互动壁纸」区块。
  const tip = '在 vivo 预览页选择应用范围时请选「桌面」；选「锁屏与桌面」会把锁屏也换成动态壁纸，已设的静态锁屏图会被覆盖。';
  assert.ok(app.includes(tip), '缺 vivo 应用范围小字提示原文');
  const wb = app.match(/function wallpaperBlockHtml\(\)\{[\s\S]*?\n\}/);
  assert.ok(wb && wb[0].includes('wp-scope-tip') && wb[0].includes(tip), '提示应在「互动壁纸」区块内渲染');
  // 锁屏状态行：仅当锁屏也是本应用动态壁纸时提示，否则空串（隐藏）。
  assert.equal(h.lockWallpaperStatusText(true), '锁屏壁纸：半亩方塘（动态）');
  assert.equal(h.lockWallpaperStatusText(false), '');
  assert.equal(h.wallpaperCloseNoteText(false), '关闭将打开系统壁纸页，选择系统自带壁纸即可；不会动锁屏的静态图。');
  assert.ok(h.wallpaperCloseNoteText(true).includes('锁屏当前也是动态壁纸'), '锁屏为动态时关闭说明应换文案');
  // 渲染接线：锁屏区块带 #lock-status（默认 hidden），互动壁纸卡关闭说明按 lockLive 取文案。
  const lb = app.match(/function lockscreenBlockHtml\(\)\{[\s\S]*?\n\}/);
  assert.ok(lb && lb[0].includes('id="lock-status"'), '锁屏壁纸区块缺 #lock-status 状态行');
  assert.ok(lb[0].includes('isLockWallpaperActive'), '锁屏区块应读取 PondHost.isLockWallpaperActive()');
  assert.ok(wb[0].includes('wallpaperCloseNoteText(lockLive)'), '关闭说明应按 lockLive 动态取文案');
  const aw = app.match(/function applyWallpaperCard\(\)\{[\s\S]*?\n\}/);
  assert.ok(aw && aw[0].includes("const ls=$('#lock-status')") && aw[0].includes('wallpaperCloseNoteText(lockLive)'), 'applyWallpaperCard 应同步锁屏状态行与关闭说明');
  assert.ok(/else if\(typeof applyWallpaperCard==='function'\)applyWallpaperCard\(\);/.test(app), '__pondLockResult 换静态锁屏后应刷新锁屏状态行');
  // 原生感知：API 24+ WallpaperManager.getWallpaperInfo(FLAG_LOCK) 判断锁屏是否本应用动态壁纸。
  assert.ok(pondWeb.includes('static boolean isOurLockWallpaper(Context context)'), 'PondWeb 缺 isOurLockWallpaper');
  assert.ok(pondWeb.includes('getWallpaperInfo(WallpaperManager.FLAG_LOCK)'), '锁屏壁纸感知须查 FLAG_LOCK');
  assert.ok(pondWeb.includes('wm.getWallpaperId(WallpaperManager.FLAG_LOCK)'), '无单独锁屏壁纸时须查 FLAG_LOCK 壁纸 id 判断是否沿用系统动态壁纸（vivo「锁屏与桌面」）');
  assert.ok(pondWeb.includes('return lockId <= 0;') && pondWeb.includes('if (!isOurWallpaper(context)) return false;'), '锁屏沿用系统壁纸的兜底判断缺失');
  assert.ok(/@JavascriptInterface\s+public boolean isLockWallpaperActive\(\) \{ return isOurLockWallpaper\(context\); \}/.test(pondWeb), 'Host 缺 isLockWallpaperActive 桥接');
  // 样式：状态行 hidden 时隐藏。
  assert.ok(css.includes('.wp-status[hidden]'), 'style.css 应保证 hidden 的状态行不显示');
});

test('版本号：version.json / package.json / csproj / app.manifest 一致（Windows 1.3.10；Android 1.3.5/23；包名 panda.skypond.app）', () => {
  const v = JSON.parse(fs.readFileSync(path.join(root, 'version.json'), 'utf8'));
  assert.equal(v.version, '1.3.10');
  assert.equal(v.android.versionName, '1.3.5', 'Android 版本名 1.3.5');
  assert.equal(v.android.versionCode, 23, 'Android versionCode 每版递增 1：22 → 23');
  assert.equal(v.android.package, 'panda.skypond.app');
  assert.equal(v.windows.fileVersion, '1.3.10.0');
  assert.equal(v.windows.manifestVersion, '1.3.10.0');
  assert.equal(JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version, '1.3.10');
  assert.ok(fs.readFileSync(path.join(root, 'native/windows/SkyPond.csproj'), 'utf8').includes('<Version>1.3.10</Version>'));
  assert.ok(fs.readFileSync(path.join(root, 'native/windows/app.manifest'), 'utf8').includes('version="1.3.10.0"'));
});


test('1.3.2 设置面板顶部描述文案：新句生效、旧句全仓清除', () => {
  assert.ok(app.includes('<p class="description">将这半亩方塘，变成你独有的天光云影。</p>'), 'renderSettings 顶部 description 应改为新句（含句末「。」）');
  assert.ok(!app.includes('小天地') && !app.includes('调成你喜欢的模样'), '旧描述文案不得残留');
});
