const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const lockLogicJava = fs.readFileSync(
  path.join(root, 'android', 'java', 'com', 'skypond', 'koipond', 'LockLogic.java'), 'utf8');

// 与 clock-position.test.cjs 同一做法：只抽取「安卓时间卡布局：纯函数区」（内含本轮锁屏/视频纯函数）进 VM。
function loadHelpers() {
  const m = app.match(/\/\/ ===== 安卓时间卡布局：纯函数区[\s\S]*?\/\/ ===== 纯函数区结束 =====/);
  assert.ok(m, '找不到安卓时间卡布局纯函数区标记');
  const code = m[0] + `
    ;globalThis.__L = { LOOP_SECONDS, evenInt, lockCrop, lockPresetAsset, loopFileName, loopFps,
      systemWallpaperAffected, restoreAction, lockNeedsManualFallback, lockImageFileName,
      LOOP_CAPSULE_MS, LOOP_CAPSULE_FADE_MS,
      loopSessionStart, loopSessionArmed, loopSessionCapsuleFade, loopSessionSummon, loopSessionToggleClock, loopSessionEnd };`;
  const sandbox = {};
  vm.runInNewContext(code, sandbox);
  const plain = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const L = sandbox.__L, H = {};
  for (const k of Object.keys(L)) H[k] = typeof L[k] === 'function' ? (...a) => plain(L[k](...a)) : plain(L[k]);
  return H;
}

const approx = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `期望 ${a}≈${b}（差 ${Math.abs(a - b)}）`);

test('锁屏居中裁剪：横源/竖源/超宽源都 cover 居中、不越界，输出尺寸偶数化且宽高比正确', () => {
  const { lockCrop } = loadHelpers();
  // 横源 1672×941（pond.webp 真实尺寸）→ 1080×2400 竖屏：取中央竖条，宽高比对齐 9:20。
  const landscape = lockCrop(1672, 941, 1080, 2400);
  assert.equal(landscape.outW, 1080);
  assert.equal(landscape.outH, 2400);
  approx(landscape.aspect, 1080 / 2400, 0.01);
  assert.ok(landscape.sx >= 0 && landscape.sy >= 0, '裁剪起点不能为负');
  assert.ok(landscape.sx + landscape.sw <= 1672 && landscape.sy + landscape.sh <= 941, '裁剪框不能超出源图');
  assert.ok(landscape.sw > 0 && landscape.sh > 0);

  // 竖源 1080×2400 → 同比例目标：整幅使用，起点 0,0。
  const portrait = lockCrop(1080, 2400, 1080, 2400);
  assert.equal(portrait.sx, 0);
  assert.equal(portrait.sy, 0);
  assert.equal(portrait.sw, 1080);
  assert.equal(portrait.sh, 2400);
  approx(portrait.aspect, 1080 / 2400);

  // 超宽源 4000×1000 → 1080×2400：只取中央窄竖条，横向居中。
  const ultrawide = lockCrop(4000, 1000, 1080, 2400);
  approx(ultrawide.aspect, 1080 / 2400, 0.01);
  assert.ok(ultrawide.sx > 0, '超宽源应横向居中裁剪');
  assert.ok(ultrawide.sx + ultrawide.sw <= 4000 && ultrawide.sy + ultrawide.sh <= 1000);
  assert.ok(ultrawide.sw < 4000, '超宽源必须裁掉两侧');

  // 目标尺寸奇数化：1079×2399 → 输出偶数 1080×2400（H264/位图友好）。
  const odd = lockCrop(1080, 2400, 1079, 2399);
  assert.equal(odd.outW % 2, 0);
  assert.equal(odd.outH % 2, 0);
  assert.equal(odd.outW, 1080);
  assert.equal(odd.outH, 2400);
});

test('锁屏预设映射：day/night → 文件名；屏幕长边 >2400 选 1264 档，否则 1080 档（边界严格大于）', () => {
  const { lockPresetAsset } = loadHelpers();
  assert.equal(lockPresetAsset('day', 1080), 'day.webp');
  assert.equal(lockPresetAsset('night', 1080), 'night.webp');
  assert.equal(lockPresetAsset('day', 2400), 'day.webp', '长边恰好 2400 仍用 1080 档');
  assert.equal(lockPresetAsset('night', 2400), 'night.webp');
  assert.equal(lockPresetAsset('day', 2401), 'day@1264.webp', '长边 2401 起用 1264 档');
  assert.equal(lockPresetAsset('night', 2736), 'night@1264.webp');
  assert.equal(lockPresetAsset('day', 2736), 'day@1264.webp');
  // 未知预设兜底白天，避免拼出不存在的文件。
  assert.equal(lockPresetAsset('whatever', 1080), 'day.webp');
  assert.equal(lockPresetAsset(null, 2736), 'day@1264.webp');
});

test('视频文件名：skypond-loop-yyyyMMdd-HHmmss.mp4，本地时间、秒位两位、补零', () => {
  const { loopFileName } = loadHelpers();
  const d1 = new Date(2026, 11, 15, 9, 5, 7); // 月份 0 基：12 月
  assert.equal(loopFileName(d1), 'skypond-loop-20261215-090507.mp4');
  const d2 = new Date(2026, 0, 2, 3, 4, 5); // 1 月 2 日 03:04:05，全部补零
  assert.equal(loopFileName(d2), 'skypond-loop-20260102-030405.mp4');
  const re = /^skypond-loop-\d{8}-\d{6}\.mp4$/;
  assert.ok(re.test(loopFileName(new Date())), '当前时间也必须匹配格式');
  // 秒位：文件名末尾时间戳最后两位等于秒。
  const d3 = new Date(2026, 11, 15, 23, 59, 59);
  const name = loopFileName(d3);
  const ts = name.match(/-(\d{6})\.mp4$/);
  assert.ok(ts, '应能从文件名取出 HHmmss 时间戳');
  assert.equal(ts[1], '235959');
  assert.equal(ts[1].slice(4), '59', '末两位必须是秒');
});

test('LOOP_SECONDS=10 常量与 quality→fps 映射（high=60，其余含 eco=30）', () => {
  const { LOOP_SECONDS, loopFps } = loadHelpers();
  assert.equal(LOOP_SECONDS, 10);
  assert.equal(loopFps('high'), 60);
  assert.equal(loopFps('eco'), 30);
  assert.equal(loopFps(undefined), 30);
  assert.equal(loopFps(null), 30);
  assert.equal(loopFps('HIGH'), 30, '严格小写 high 才给 60');
  assert.equal(loopFps('60'), 30);
});

test('双端同构守卫：Java LockLogic 与 JS 同口径（10 秒、两档文件名、同一文件名格式、fps 映射）', () => {
  assert.match(lockLogicJava, /LOOP_SECONDS\s*=\s*10/, 'Java 必须固定 10 秒');
  assert.match(lockLogicJava, /base\s*\+\s*"@1264\.webp"/, 'Java 1264 档命名一致');
  assert.match(lockLogicJava, /base\s*\+\s*"\.webp"/, 'Java 1080 档命名一致');
  assert.match(lockLogicJava, /yyyyMMdd-HHmmss/, 'Java 文件名时间戳格式一致');
  assert.match(lockLogicJava, /"high"\.equals\(quality\)\s*\?\s*60\s*:\s*30/, 'Java fps 映射一致');
  // 录制服务必须先 startForeground 再 getMediaProjection（targetSdk34 顺序红线）。
  const svc = fs.readFileSync(path.join(root, 'android', 'java', 'com', 'skypond', 'koipond', 'LoopRecordService.java'), 'utf8');
  const iFg = svc.indexOf('startForegroundCompat(');
  const iProj = svc.indexOf('getMediaProjection(');
  assert.ok(iFg >= 0 && iProj >= 0 && iFg < iProj, '必须先 startForegroundCompat 再 getMediaProjection');
  assert.match(svc, /FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION/, '必须声明 mediaProjection 前台服务类型');
});

test('打包白名单守卫：构建脚本把 assets/lockscreen/*.webp 拷进 APK，且仅安卓脚本含该拷贝', () => {
  const build = fs.readFileSync(path.join(root, 'scripts', 'build-android-linux.sh'), 'utf8');
  assert.match(build, /assets\/lockscreen/, '安卓构建脚本必须拷贝 lockscreen 目录');
  assert.match(build, /day@1264\.webp/, '必须包含 1264 档文件名');
  const win = fs.readFileSync(path.join(root, 'scripts', 'build-windows.sh'), 'utf8');
  assert.ok(!/lockscreen/.test(win), 'Windows 构建不得打包锁屏图');
});

test('BUG-1 桌面连带检测（JS 纯函数）：id 变化或动态→静态即连带；还原动作 0/1/2 正确', () => {
  const { systemWallpaperAffected, restoreAction } = loadHelpers();
  assert.equal(systemWallpaperAffected(5, 5, false, false), false, 'id 不变且始终静态→不连带');
  assert.equal(systemWallpaperAffected(5, 6, false, false), true, '系统壁纸 id 变化→连带');
  assert.equal(systemWallpaperAffected(5, 5, true, false), true, '原动态设后变静态→连带（即使 id 相同）');
  assert.equal(systemWallpaperAffected(5, 6, true, false), true, '动态→静态且 id 变→连带');
  assert.equal(systemWallpaperAffected(5, 5, true, true), false, '始终动态（独立锁屏机型）→不连带');
  assert.equal(restoreAction(false, false), 0, '未连带无需动作');
  assert.equal(restoreAction(true, false), 1, '原静态→快照自动还原');
  assert.equal(restoreAction(true, true), 2, '原动态→手动恢复入口');
  assert.equal(restoreAction(false, true), 0, '未连带时即便原本动态也无需动作');
});

test('BUG-1/BUG-4/录制两阶段：Java 与 JS 同构，关键顺序与桥存在', () => {
  assert.match(lockLogicJava, /static boolean systemWallpaperAffected\(/, 'Java 必须有 systemWallpaperAffected');
  assert.match(lockLogicJava, /static int restoreAction\(/, 'Java 必须有 restoreAction');
  assert.match(lockLogicJava, /sysIdBefore\s*!=\s*sysIdAfter/, 'Java id 变化信号');
  assert.match(lockLogicJava, /liveBefore\s*&&\s*!liveAfter/, 'Java 动态→静态信号');

  const lockWall = fs.readFileSync(path.join(root, 'android', 'java', 'com', 'skypond', 'koipond', 'LockWallpaper.java'), 'utf8');
  assert.match(lockWall, /FLAG_LOCK/, '仍以 FLAG_LOCK 设锁屏');
  assert.match(lockWall, /safeWallpaperId\(wm, WallpaperManager\.FLAG_SYSTEM\)/, '设前/后复查系统壁纸 id（经 safeWallpaperId 兜底）');
  assert.match(lockWall, /wm\.getWallpaperId\(which\)/, '底层调用 WallpaperManager.getWallpaperId');
  assert.match(lockWall, /getWallpaperInfo\(\)/, '复查动态壁纸信息');
  assert.match(lockWall, /setBitmap\(snapshot/, '原静态用快照 setBitmap(FLAG_SYSTEM) 自动还原');
  assert.match(lockWall, /needLiveRestore/, '原动态返回 needLiveRestore 供网页改按钮文案');

  const pw = fs.readFileSync(path.join(root, 'android', 'java', 'com', 'skypond', 'koipond', 'PondWeb.java'), 'utf8');
  // BUG-4：在 openLockWallpaperSettings 方法体内断言回退顺序（避开 javadoc 注释里的同名文字）。
  const sig = pw.indexOf('public void openLockWallpaperSettings()');
  const body = pw.slice(sig, sig + 1800);
  const iLive = body.indexOf('ACTION_LIVE_WALLPAPER_CHOOSER');
  const iSet = body.indexOf('Intent.ACTION_SET_WALLPAPER');
  const iHome = body.indexOf('ACTION_HOME_SETTINGS');
  assert.ok(iLive >= 0 && iSet >= 0 && iHome >= 0, '三级回退都要在方法体内');
  assert.ok(iLive < iSet && iSet < iHome, 'BUG-4 顺序必须是 动态壁纸选择器→ACTION_SET_WALLPAPER→系统设置首页');
  assert.match(pw, /beginLoopRecording/, 'JS 桥必须暴露 beginLoopRecording');

  const svc = fs.readFileSync(path.join(root, 'android', 'java', 'com', 'skypond', 'koipond', 'LoopRecordService.java'), 'utf8');
  assert.match(svc, /ACTION_BEGIN/, '服务必须有 ACTION_BEGIN 第二阶段动作');
  assert.match(svc, /onLoopArmed/, '服务必须有 onLoopArmed 武装就绪回调');
  assert.match(svc, /private void beginRecording\(\)/, 'beginRecording 才真正 start MediaRecorder');
  const main = fs.readFileSync(path.join(root, 'android', 'java', 'com', 'skypond', 'koipond', 'MainActivity.java'), 'utf8');
  assert.match(main, /__pondLoopArmed/, 'MainActivity 必须把 armed 转发给网页');
  assert.match(main, /enterRecordingImmersive/, '录制期必须进入真沉浸');
  assert.match(main, /WindowInsets\.Type\.systemBars\(\)/, 'API30+ 用 WindowInsetsController 隐藏系统栏');
});

test('录制状态机①：默认隐藏时间卡；胶囊切换只改会话态；结束完全复位', () => {
  const { loopSessionStart, loopSessionToggleClock, loopSessionEnd } = loadHelpers();
  let s = loopSessionStart(true);
  assert.equal(s.active, true);
  assert.equal(s.phase, 'arming');
  assert.equal(s.clockHidden, true, '默认开→会话初始即隐藏时间卡');
  s = loopSessionToggleClock(s);
  assert.equal(s.clockHidden, false, '胶囊切到显示');
  assert.equal(s.hideClock, false);
  s = loopSessionToggleClock(s);
  assert.equal(s.clockHidden, true, '再切回隐藏');
  const e = loopSessionEnd();
  assert.equal(e.active, false);
  assert.equal(e.phase, 'idle');
  assert.equal(e.clockHidden, false, '结束后隐藏态复位');
  assert.equal(e.hideClock, false);
  assert.equal(e.capsule, false);
  assert.deepEqual(loopSessionToggleClock(e), e, '非活跃会话切换必须原样返回');
});

test('录制状态机②：3s 胶囊+350ms 淡出短于 10s；armed→capsule→recording 迁移正确，唤回仅录制中有效', () => {
  const H = loadHelpers();
  assert.equal(H.LOOP_CAPSULE_MS, 3000);
  assert.equal(H.LOOP_CAPSULE_FADE_MS, 350);
  assert.ok(H.LOOP_CAPSULE_MS + H.LOOP_CAPSULE_FADE_MS < H.LOOP_SECONDS * 1000, '胶囊+淡出必须短于 10s 录制窗口');
  let s = H.loopSessionStart(true);
  assert.equal(s.phase, 'arming');
  s = H.loopSessionArmed(s);
  assert.equal(s.phase, 'capsule');
  assert.equal(s.capsule, true, 'armed 后胶囊展示');
  s = H.loopSessionCapsuleFade(s);
  assert.equal(s.phase, 'recording');
  assert.equal(s.capsule, false, '淡出后进入录制且胶囊隐藏');
  const summoned = H.loopSessionSummon(s);
  assert.equal(summoned.phase, 'recording');
  assert.equal(summoned.capsule, true, '录制中可唤回胶囊');
  // 非 recording 阶段：summon / capsuleFade 都不得改变状态。
  const armed = H.loopSessionArmed(H.loopSessionStart(false));
  assert.deepEqual(H.loopSessionSummon(armed), armed, 'capsule 阶段 summon 无效');
  assert.deepEqual(H.loopSessionCapsuleFade(summoned), summoned, 'recording 阶段再 fade 无效');
});

test('录制状态机③：胶囊临时切换不写回 settings；仅确认层勾选持久化；恢复函数清类且不改设置', () => {
  const capHandler = app.slice(app.indexOf("cap.addEventListener('click'"), app.indexOf("hit.addEventListener('click'"));
  assert.ok(!/settings\.loopHideClock\s*=/.test(capHandler), '胶囊点击切换不得写 settings.loopHideClock');
  const startFn = app.slice(app.indexOf('function startLoopRecording'), app.indexOf('window.__pondLoopArmed='));
  assert.match(startFn, /settings\.loopHideClock\s*=\s*!!cb\.checked/, '仅确认层勾选态写回持久化');
  assert.match(startFn, /loopSessionStart\(settings\.loopHideClock\)/, '用持久化偏好初始化会话');
  const restoreFn = app.slice(app.indexOf('function restoreLoopSession'), app.indexOf('// BUG-1：锁屏设置结果'));
  assert.match(restoreFn, /classList\.remove\('loop-recording','loop-hide-clock'\)/, '恢复必须移除录制/隐藏类');
  assert.match(restoreFn, /clearTimeout\(loopCapsuleTimer\)/, '恢复必须清胶囊定时器');
  assert.ok(!/settings\.loopHideClock/.test(restoreFn), '恢复不得回写设置');
  // 录制期不得再创建自绘角标（BUG-2）。
  assert.ok(!/loop-rec-indicator/.test(app), '旧自绘录制角标 #loop-rec-indicator 必须从 app.js 删除');
});

test('需求C 品牌卡：新英文标语逗号后断两行；旧标语在源码中 0 处', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(html, /<p class="brand-tagline"><span>A SKY POND,<\/span><span>PEACE OF MIND<\/span><\/p>/, '品牌卡必须是逗号后断两行的新标语');
  const about = fs.readFileSync(path.join(root, 'about', 'index.html'), 'utf8');
  assert.match(about, /A SKY POND, PEACE OF MIND/, '关于页 eyebrow 同步新标语');
  // 递归扫描源码文本（排除依赖/构建产物与 android 下生成的 assets），旧标语必须 0 处。
  const hits = [];
  const walk = (dir) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, ent.name);
      const rel = path.relative(root, p);
      if (/(^|\/)(\.git|node_modules|dist|build|bin|obj)(\/|$)/.test(rel)) continue;
      if (rel === 'android/assets' || rel.startsWith('android/assets/')) continue;
      if (ent.isDirectory()) walk(p);
      else if (/\.(html?|js|mjs|css|json|md|txt|csproj|sh)$/i.test(ent.name)) {
        if (fs.readFileSync(p, 'utf8').includes('A LITTLE POND, A QUIET MIND')) hits.push(rel);
      }
    }
  };
  walk(root);
  assert.deepEqual(hits, [], '旧标语不得残留在任何源码/文档：' + hits.join(', '));
});

test('需求C 字体样式：@font-face 家族/变量栈、印章严格正方、标题与竖排统一栈', () => {
  const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
  assert.match(css, /@font-face\{font-family:"SkyPond Serif";src:url\("assets\/fonts\/skypond-serif\.woff2"\) format\("woff2"\)/, '必须有 SkyPond Serif 的 woff2 @font-face');
  assert.match(css, /--brand-font:"SkyPond Serif","Noto Serif SC","Source Han Serif SC","Songti SC",serif/, '必须定义统一字体栈变量');
  // 1.3.2 第十一轮：品牌卡印章改为「朱红太极双鲤」图片（assets/seal.webp），不再用「观」字。
  const seal = css.slice(css.indexOf('.seal{'), css.indexOf('}', css.indexOf('.seal{')) + 1);
  assert.match(seal, /aspect-ratio:1\/1/, '印章必须 aspect-ratio:1/1 严格正方');
  assert.match(seal, /width:38px/, '印章宽 38px');
  assert.match(seal, /height:auto/, '印章高度 auto 配合正方');
  assert.match(seal, /object-fit:contain/, '印章图片按比例完整显示');
  assert.ok(!/font-|font:|box-shadow|border:|background:|color:/.test(seal), '印章改图片后不得保留字体/描边/内阴影/底色（图上自带白内框，避免双框）');
  const sealMobile = css.slice(css.indexOf('.seal{width:30px') , css.indexOf('}', css.indexOf('.seal{width:30px')) + 1);
  assert.ok(css.includes('.seal{width:30px'), '手机媒体查询印章应保持 30px');
  assert.ok(!/font-size/.test(sealMobile), '手机印章规则不再有字号');
  assert.ok(!/\.seal\{[^}]*font-size/.test(css), '全文件 .seal 不得再有 font-size');
  const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(index, /<img class="seal" src="assets\/seal\.webp" srcset="assets\/seal-128\.webp 128w, assets\/seal\.webp 256w" sizes="\(max-width:600px\) 30px, 38px" alt="" aria-hidden="true"/,
    '品牌卡印章必须是 <img class="seal">，src=assets/seal.webp，无 alt 文本、aria-hidden 保留');
  assert.ok(!/<span class="seal"[^>]*>观<\/span>/.test(index), '旧的「观」字印章必须移除');
  for (const sel of ['.masthead h1{', '.masthead p{', '.verse>span{', '.verse i{', 'h2{']) {
    const i = css.indexOf(sel);
    const rule = css.slice(i, css.indexOf('}', i) + 1);
    assert.match(rule, /var\(--brand-font\)/, sel + ' 必须使用品牌字体栈');
  }
  assert.ok(!/h2\{font:500 25px "Songti SC"/.test(css), 'h2 旧的裸 Songti 简写必须移除');
  assert.ok(!/\.seal\{[^}]*height:45px/.test(css), '印章旧的非正方 37×45 必须移除');
});

test('1.3.2 第十一轮：印章资源 assets/seal.webp 方图/紧裁 → 三端白名单', () => {
  const sealPath = path.join(root, 'assets', 'seal.webp');
  assert.ok(fs.existsSync(sealPath), '缺 assets/seal.webp');
  const buf = fs.readFileSync(sealPath);
  assert.equal(buf.slice(0, 4).toString('latin1'), 'RIFF', 'webp 应为 RIFF 容器');
  assert.equal(buf.slice(8, 12).toString('latin1'), 'WEBP');
  assert.equal(buf.slice(12, 16).toString('latin1'), 'VP8X', '带透明/扩展头的 webp');
  const w = buf.readUIntLE(24, 3) + 1, h = buf.readUIntLE(27, 3) + 1;
  assert.equal(w, 256, 'seal.webp 宽 256');
  assert.equal(h, 256, 'seal.webp 高 256（严格方图）');
  assert.ok(buf.length < 60 * 1024, 'seal.webp 体积应 <60KB，实际 ' + buf.length);
  const small = fs.readFileSync(path.join(root, 'assets', 'seal-128.webp'));
  assert.equal(small.readUIntLE(24, 3) + 1, 128);
  assert.equal(small.readUIntLE(27, 3) + 1, 128);
  const android = fs.readFileSync(path.join(root, 'scripts', 'build-android-linux.sh'), 'utf8');
  const web = fs.readFileSync(path.join(root, 'scripts', 'build.mjs'), 'utf8');
  const csproj = fs.readFileSync(path.join(root, 'native', 'windows', 'SkyPond.csproj'), 'utf8');
  assert.ok(android.includes('assets/seal.webp') && android.includes('assets/seal-128.webp'), '安卓构建必须拷印章资源');
  assert.ok(web.includes("'assets/seal.webp'") && web.includes("'assets/seal-128.webp'"), 'Web 构建白名单必须含印章');
  assert.ok(csproj.includes('assets\\seal.webp') && csproj.includes('assets\\seal-128.webp'), 'Windows csproj 必须含印章 Content');
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  assert.ok(sw.includes("'/assets/seal.webp'"), 'sw.js 预缓存清单应含印章');
});

test('需求C 字体产物与三端白名单：woff2<30KB 且为 wOF2、OFL 随包、三端都拷字体', () => {
  const woff = path.join(root, 'assets', 'fonts', 'skypond-serif.woff2');
  const buf = fs.readFileSync(woff);
  assert.equal(buf.slice(0, 4).toString('latin1'), 'wOF2', '必须是 woff2 容器');
  assert.ok(buf.length < 30 * 1024, '子集必须 <30KB，实际 ' + buf.length + ' B');
  assert.ok(fs.existsSync(path.join(root, 'assets', 'fonts', 'OFL.txt')), 'OFL.txt 必须随包');
  const android = fs.readFileSync(path.join(root, 'scripts', 'build-android-linux.sh'), 'utf8');
  assert.match(android, /assets\/fonts\/skypond-serif\.woff2/, '安卓构建必须拷字体');
  const web = fs.readFileSync(path.join(root, 'scripts', 'build.mjs'), 'utf8');
  assert.match(web, /assets\/fonts\/skypond-serif\.woff2/, 'Web 构建必须拷字体');
  assert.match(web, /'assets\/fonts'/, 'Web 构建必须建 fonts 目录');
  const csproj = fs.readFileSync(path.join(root, 'native', 'windows', 'SkyPond.csproj'), 'utf8');
  assert.match(csproj, /assets\\fonts\\skypond-serif\.woff2/, 'Windows csproj 必须含字体 Content');
  assert.match(csproj, /web\\assets\\fonts/, 'Windows 必须保留 fonts 子目录 Link');
});

test('定稿锁屏四图：存在、单张≤400KiB、合计≤1.6MB（防止误重渲染/重压）', () => {
  const dir = path.join(root, 'assets', 'lockscreen');
  const files = ['day.webp', 'night.webp', 'day@1264.webp', 'night@1264.webp'];
  let total = 0;
  for (const f of files) {
    const st = fs.statSync(path.join(dir, f));
    assert.ok(st.size > 0, f + ' 必须存在且非空');
    assert.ok(st.size <= 400 * 1024, f + ' 单张不得超过 400KiB，实际 ' + st.size);
    total += st.size;
  }
  assert.ok(total <= 1600 * 1024, '四图合计不得超过 1.6MB，实际 ' + total);
});

test('假成功判定/兜底分流（JS 纯函数）：动态壁纸占用直接兜底；设后锁屏 id 未变判假成功；id 变化才算成功', () => {
  const { lockNeedsManualFallback } = loadHelpers();
  // liveBefore=true（vivo 主题动态壁纸接管桌面+锁屏）：不论 id 怎样都直接走兜底，不再先调 setBitmap。
  assert.equal(lockNeedsManualFallback(true, 8, 8), true, '动态占用且 id 未变→兜底');
  assert.equal(lockNeedsManualFallback(true, 8, 9), true, '动态占用即便 id 变了也走兜底（不再直接设）');
  // 静态基线：id 变化才算真设上；id 未变＝假成功（不抛异常但没生效）→兜底。
  assert.equal(lockNeedsManualFallback(false, 5, 6), false, '静态基线 id 变化→真正成功，不兜底');
  assert.equal(lockNeedsManualFallback(false, 7, 7), true, '静态基线 id 未变→假成功，必须兜底');
  assert.equal(lockNeedsManualFallback(false, 0, 0), true, '取不到 id（同值）也按假成功兜底');
});

test('兜底相册文件名：skypond-lockscreen-<kind>-<毫秒时间戳>.png，kind 非法回落 day', () => {
  const { lockImageFileName } = loadHelpers();
  assert.equal(lockImageFileName('day', 1797385000000), 'skypond-lockscreen-day-1797385000000.png');
  assert.equal(lockImageFileName('night', 1797385000123), 'skypond-lockscreen-night-1797385000123.png');
  assert.equal(lockImageFileName('pick', 42), 'skypond-lockscreen-pick-42.png');
  assert.equal(lockImageFileName(null, 1), 'skypond-lockscreen-day-1.png', '未知 kind 回落 day');
  assert.equal(lockImageFileName('whatever', 1), 'skypond-lockscreen-day-1.png');
  assert.ok(/^skypond-lockscreen-(day|night|pick)-\d+\.png$/.test(lockImageFileName('night', Date.now())));
});

test('锁屏兜底：Java LockLogic 同构 + LockWallpaper 先判动态/再核实 id，不抛异常也不再假成功', () => {
  assert.match(lockLogicJava, /static boolean lockNeedsManualFallback\(/, 'Java 必须有 lockNeedsManualFallback');
  assert.match(lockLogicJava, /static String lockImageFileName\(/, 'Java 必须有 lockImageFileName');
  assert.match(lockLogicJava, /if\s*\(liveBefore\)\s*return\s+true/, 'liveBefore 必须先行短路');
  assert.match(lockLogicJava, /lockIdAfter\s*==\s*lockIdBefore/, 'id 未变必须判假成功');
  assert.match(lockLogicJava, /skypond-lockscreen-/, 'Java 文件名前缀必须一致');

  const lockWall = fs.readFileSync(path.join(root, 'android', 'java', 'com', 'skypond', 'koipond', 'LockWallpaper.java'), 'utf8');
  // liveBefore 分支必须在 setBitmap 调用之前（不白调）。
  const iLiveBranch = lockWall.indexOf('if (liveBefore) {');
  const iSet = lockWall.indexOf('wm.setBitmap(lockBmp, null, true, WallpaperManager.FLAG_LOCK)');
  assert.ok(iLiveBranch > 0 && iSet > 0 && iLiveBranch < iSet, 'liveBefore 直接兜底必须早于 setBitmap 调用');
  // 设前/设后都要取 FLAG_LOCK 的 id，结果交给纯函数判定。
  assert.ok(lockWall.includes('safeWallpaperId(wm, WallpaperManager.FLAG_LOCK)'), '必须取 FLAG_LOCK 的 wallpaperId');
  assert.match(lockWall, /setBitmap\(FLAG_LOCK\) ret=/, '必须记录 setBitmap 返回值与 id 前后值日志');
  assert.match(lockWall, /lockNeedsManualFallback\(liveBefore, lockIdBefore, lockIdAfter\)/, '必须用纯函数判定兜底');
  assert.match(lockWall, /manualFallback\(/, '必须有替代路径方法');
  assert.match(lockWall, /已保存锁屏图到相册/, '兜底文案必须是真话：已存相册，请到系统壁纸页选锁屏');
  assert.match(lockWall, /IS_PENDING/, 'Android 10+ 写相册必须用 IS_PENDING');
  assert.match(lockWall, /RELATIVE_PATH,\s*Environment\.DIRECTORY_PICTURES\s*\+\s*"\/SkyPond"/, '必须写入 Pictures/SkyPond');
  assert.ok(!/Result\.success\("锁屏壁纸已设置"\)[\s\S]{0,80}lockIdAfter\s*==\s*lockIdBefore/.test(lockWall), 'id 未变时绝不能落 success 文案');

  const main = fs.readFileSync(path.join(root, 'android', 'java', 'com', 'skypond', 'koipond', 'MainActivity.java'), 'utf8');
  assert.match(main, /launchSystemWallpaperForUri/, 'MainActivity 必须有系统壁纸页入口');
  const iCrop = main.indexOf('getCropAndSetWallpaperIntent');
  const iAttach = main.indexOf('Intent.ACTION_ATTACH_DATA');
  assert.ok(iCrop > 0 && iAttach > iCrop, '回退顺序必须 getCropAndSetWallpaperIntent → ACTION_ATTACH_DATA');
  const pw = fs.readFileSync(path.join(root, 'android', 'java', 'com', 'skypond', 'koipond', 'PondWeb.java'), 'utf8');
  assert.match(pw, /r\.manual\s*&&\s*r\.imageUri\s*!=\s*null/, 'PondWeb 必须在 manual 且存成功时拉起系统壁纸页');
});

test('锁屏结果文案：必须提示「桌面被一并改静态时，到手机动态壁纸→设为壁纸→选桌面恢复」', () => {
  const lockWall = fs.readFileSync(path.join(root, 'android', 'java', 'com', 'skypond', 'koipond', 'LockWallpaper.java'), 'utf8');
  // vivo 实测：相册「设为锁屏」流程会把桌面一起改成静态；「手机动态壁纸 → 设为壁纸」预览页选范围「桌面」可恢复动态且锁屏保持静态。
  assert.match(lockWall, /HINT_DESKTOP_LIVE\s*=\s*"如果桌面被系统一并改成静态，请在「手机动态壁纸」里点「设为壁纸」/, 'Java 必须有桌面恢复指引常量');
  assert.match(lockWall, /Result\.success\("锁屏壁纸已设置。" \+ HINT_DESKTOP_LIVE\)/, '成功提示必须带桌面恢复指引');
  const fb = lockWall.slice(lockWall.indexOf('private static Result manualFallback'));
  const hintUses = (fb.match(/HINT_DESKTOP_LIVE/g) || []).length;
  assert.ok(hintUses >= 2, '兜底两种分支文案都必须带桌面恢复指引');
  assert.ok(app.includes('若设置后桌面被系统一并改成静态'), '面板锁屏说明必须写清桌面恢复步骤');
  assert.ok(app.includes('选择应用范围选为「桌面」'), '面板说明必须写明 vivo 预览页选「桌面」范围');
});

test('录屏授权：Android 14+ 必须用 default-display 配置关掉「单个应用」共享（vivo 选择器回来 RESULT_CANCELED）', () => {
  const main = fs.readFileSync(path.join(root, 'android', 'java', 'com', 'skypond', 'koipond', 'MainActivity.java'), 'utf8');
  assert.match(main, /MediaProjectionConfig\.createConfigForDefaultDisplay\(\)/, 'SDK34+ 必须传 default-display 配置');
  assert.match(main, /Build\.VERSION\.SDK_INT\s*>=\s*34/, '必须按 SDK 版本分支');
  assert.match(main, /mpm\.createScreenCaptureIntent\(android\.media\.projection\.MediaProjectionConfig/, 'SDK34+ 走带配置的 createScreenCaptureIntent');
  assert.match(main, /mpm\.createScreenCaptureIntent\(\)/, '低版本保留无参调用');
  assert.match(main, /onActivityResult req=/, '必须保留 onActivityResult 诊断日志');
});
