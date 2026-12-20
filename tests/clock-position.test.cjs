const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const pondWeb = fs.readFileSync(path.join(root, 'android', 'java', 'com', 'skypond', 'koipond', 'PondWeb.java'), 'utf8');

// app.js 是浏览器脚本（顶层即访问 document），不能直接 require；这里按既有 ui.test.cjs 的做法，
// 只把「安卓时间卡布局」纯函数区（标记注释之间、不碰 DOM）抽出来放进 VM 跑。
function loadHelpers() {
  const m = app.match(/\/\/ ===== 安卓时间卡布局：纯函数区[\s\S]*?\/\/ ===== 纯函数区结束 =====/);
  assert.ok(m, '找不到安卓时间卡布局纯函数区标记');
  const code = m[0] + `
    ;globalThis.__T = {
      ANDROID_CLOCK_SAFE, appDockClearFor, defaultClockLayout, isFinitePoint, normalizePoint, normalizeClockLayout,
      androidSafeRect, builtinClockCenter, clampClockCenter, effectiveClockCenter,
      clockSnapCandidates, snapClockCenter, setDefaultPos, restorePosition, clearDefaultPos,
      rectsOverlap, avoidCutouts
    };`;
  const sandbox = {};
  vm.runInNewContext(code, sandbox);
  // VM 跨 realm 的对象原型不同，strict deepEqual 会判「同结构但非同一原型」；把纯数据返回值经 JSON 落到当前 realm。
  const plain = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const T = sandbox.__T, H = {};
  for (const k of Object.keys(T)) H[k] = typeof T[k] === 'function' ? (...args) => plain(T[k](...args)) : plain(T[k]);
  return H;
}

const approx = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `期望 ${a}≈${b}（差 ${Math.abs(a - b)}）`);

// 一套典型手机几何：393×852（≤600 手机档），卡片约 150×44，壁纸模式（dockReserve 60、卡片顶部下限固定 topMin=2，不叠 safe-top）。
function geom(over = {}) {
  const vw = over.vw || 393, vh = over.vh || 852, cardW = over.cardW || 150, cardH = over.cardH || 44;
  const wallpaper = over.wallpaper !== false;
  const insets = over.insets || {};
  const rect = loadHelpers().androidSafeRect(vw, vh, wallpaper, insets);
  return { vw, vh, cardW, cardH, wallpaper, insets, rect };
}

test('默认值兜底：无存档/旧五档字符串/未知值/非法结构都静默退化为内置默认（不迁移、不报错）', () => {
  const h = loadHelpers();
  for (const bad of [undefined, null, 'bottom-center', 'bottom-left', 'bottom-right', 'top-right', 'top-left',
    'garbage', 123, true, {}, { position: 'x' }, { defaultPos: [1] }, { position: { x: 'a', y: 1 } }]) {
    const out = h.normalizeClockLayout(bad);
    assert.deepEqual(out, { position: null, defaultPos: null }, `非法输入应退化为内置默认：${JSON.stringify(bad)}`);
  }
  // 合法点被夹到 [0,1]，越界值不会污染坐标。
  assert.deepEqual(h.normalizeClockLayout({ position: { x: 2, y: -1 }, defaultPos: { x: .5, y: .5 } }),
    { position: { x: 1, y: 0 }, defaultPos: { x: .5, y: .5 } });
});

test('内置默认锚点：壁纸在 Launcher Dock 正上方底部居中，App 模式贴网页 dock 胶囊上沿（6px 间隙）', () => {
  const h = loadHelpers();
  // 393×852（≤600 手机档）：壁纸 dockReserve=60；App appDockClearFor(393)=94+6=100。
  const wp = geom({ wallpaper: true });
  assert.equal(wp.rect.bottom, 852 - 60, '壁纸安全矩形下边界应为 vh-dockReserve(60)');
  const bWp = h.builtinClockCenter(wp.vw, wp.vh, wp.cardW, wp.cardH, true, wp.insets);
  assert.equal(bWp.x, .5);
  approx(bWp.y, (wp.rect.bottom - wp.cardH / 2) / wp.vh);
  // 壁纸 bottom=852-60=792，卡高 44 → 中心 y=(792-22)/852=770/852≈0.9038。
  approx(bWp.y, 770 / 852, 1e-4);
  const app = geom({ wallpaper: false });
  assert.equal(app.rect.bottom, 852 - 100, '手机 App 安全矩形下边界应为 vh-appDockClear(100)');
  const bApp = h.builtinClockCenter(app.vw, app.vh, app.cardW, app.cardH, false, app.insets);
  assert.equal(bApp.x, .5);
  // App bottom=852-100=752 → 中心 y=(752-22)/852=730/852≈0.8568；卡底距 dock 胶囊上沿(852-94=758)恰 6px。
  approx(bApp.y, 730 / 852, 1e-4);
  assert.ok(bApp.y < bWp.y, 'App 模式默认卡应比壁纸模式更靠上（App 还要让网页 dock）');
  // 平板/宽屏档（800×1280，>600）：dock 上沿距底 81，appDockClear=87，间隙同样 6px。
  const tab = geom({ vw: 800, vh: 1280, wallpaper: false });
  assert.equal(tab.rect.bottom, 1280 - 87, '平板 App 安全矩形下边界应为 vh-87');
  assert.equal(1280 - tab.rect.bottom, 87);
});

test('边界钳制：卡片中心被夹进安全矩形，整张卡（含半宽半高）不被裁掉；下边界与新常量同源', () => {
  const h = loadHelpers();
  // 壁纸档（geom 默认 wallpaper=true）：下边界 = vh - dockReserve(60)。
  const g = geom();
  assert.equal(g.rect.bottom, g.vh - 60, '壁纸安全矩形下边界应为 vh-60');
  const clamped = h.clampClockCenter(-10, 10, g.vw, g.vh, g.cardW, g.cardH, g.rect);
  // 中心像素坐标
  const cx = clamped.x * g.vw, cy = clamped.y * g.vh;
  assert.ok(cx - g.cardW / 2 >= g.rect.left - 1e-6, '卡左缘不得越过安全区左界');
  assert.ok(cx + g.cardW / 2 <= g.rect.right + 1e-6, '卡右缘不得越过安全区右界');
  assert.ok(cy - g.cardH / 2 >= g.rect.top - 1e-6, '卡上缘不得越过安全区上界');
  assert.ok(cy + g.cardH / 2 <= g.rect.bottom + 1e-6, '卡下缘不得越过安全区下界');
  // 极端外推被夹到左下角候选位置。
  approx(clamped.x, (g.rect.left + g.cardW / 2) / g.vw, 1e-9);
  approx(clamped.y, (g.rect.bottom - g.cardH / 2) / g.vh, 1e-9);
  // 手机 App 档：极端下拖被夹到 vh-100，卡底距 dock 胶囊上沿(vh-94)恰 6px（4~6px 目标的上沿），不压 dock/手势条。
  const ga = geom({ wallpaper: false });
  assert.equal(ga.rect.bottom, ga.vh - 100, '手机 App 下边界应为 vh-100');
  const ca = h.clampClockCenter(.5, 10, ga.vw, ga.vh, ga.cardW, ga.cardH, ga.rect);
  const cardBottomA = ca.y * ga.vh + ga.cardH / 2;
  assert.ok(Math.abs(cardBottomA - ga.rect.bottom) < 1e-6, '最低钳制位卡底应等于安全矩形下边界');
  assert.equal(ga.vh - 94 - cardBottomA, 6, '手机最低位卡底→dock 胶囊上沿应为 6px');
  // 平板 App 档（800×1280）：下边界 vh-87，dock 上沿 vh-81，间隙同为 6px。
  const gt = geom({ vw: 800, vh: 1280, wallpaper: false });
  assert.equal(gt.rect.bottom, 1280 - 87, '平板 App 下边界应为 vh-87');
  const ct = h.clampClockCenter(.5, 10, 800, 1280, gt.cardW, gt.cardH, gt.rect);
  const cardBottomT = ct.y * 1280 + gt.cardH / 2;
  assert.equal(1280 - 81 - cardBottomT, 6, '平板最低位卡底→dock 胶囊上沿应为 6px');
  // —— 顶部钳制（1.3.1 第三轮：卡片不叠 safe-top）：App/壁纸统一固定 topMin=2，仅防裁切；safeTop 再大也不抬高卡片。——
  assert.equal(g.rect.top, 2, '壁纸安全矩形上界应为固定 2（不读 safe-top）');
  assert.equal(ga.rect.top, 2, 'App 安全矩形上界也应为固定 2（与壁纸同一常量）');
  // 真机 App 经 MainActivity 注入 --safe-top≈40（getSafeInsetTop/d）；旧实现 top=safeTop+8=48，正是真机 48px 空隙根因。
  const gInset = geom({ wallpaper: true, insets: { safeTop: 40 } });
  const aInset = geom({ wallpaper: false, insets: { safeTop: 40 } });
  assert.equal(gInset.rect.top, 2, '壁纸即便 safe-top=40，上界仍为 2（卡片不叠 safe-top）');
  assert.equal(aInset.rect.top, 2, 'App 即便 safe-top=40，上界仍为 2（同规则）');
  // 极端上拖（ny=-10）被夹到上界：卡上缘恰好等于 rect.top=2，且不越过视口顶（不裁切）。
  const ctTop = h.clampClockCenter(.5, -10, g.vw, g.vh, g.cardW, g.cardH, g.rect);
  const cardTop = ctTop.y * g.vh - g.cardH / 2;
  assert.ok(Math.abs(cardTop - 2) < 1e-6, '最高钳制位卡上缘应等于 2');
  assert.ok(cardTop >= 0 - 1e-6, '卡上缘不得越过视口顶（不被裁切）');
  // 带大 inset 时最高位仍贴 2（旧实现会是 safeTop+8=48）。
  const ctTopI = h.clampClockCenter(.5, -10, aInset.vw, aInset.vh, aInset.cardW, aInset.cardH, aInset.rect);
  const cardTopI = ctTopI.y * aInset.vh - aInset.cardH / 2;
  assert.ok(Math.abs(cardTopI - 2) < 1e-6, 'safe-top=40 时最高位卡上缘仍应为 2（不叠加）');
});

test('回归：卡片顶部不叠 safe-top（真机壁纸 48px 空隙根因）——App 注入 safeTop=40 与壁纸无 safeTop 都贴顶 2px', () => {
  const h = loadHelpers();
  const vw = 412, vh = 915, cardW = 199, cardH = 47;
  // 真机：App 经 MainActivity 注入 --safe-top≈40（getSafeInsetTop/d）；壁纸服务不注入（=0）。
  const appRect = h.androidSafeRect(vw, vh, false, { safeTop: 40, safeBottom: 0, safeLeft: 0, safeRight: 0 });
  const wpRect = h.androidSafeRect(vw, vh, true, {});
  assert.equal(appRect.top, 2, 'App 顶部下限必须是 2，而不是 safeTop40+8=48');
  assert.equal(wpRect.top, 2, '壁纸顶部下限也是 2');
  // 极端上拖（position.y=-0.1）经 effectiveClockCenter 后，两模式卡顶都=2（±0.5），且同一存档渲染一致。
  const gA = { vw, vh, cardW, cardH, wallpaper: false, insets: { safeTop: 40 }, rect: appRect, cutouts: [] };
  const gW = { vw, vh, cardW, cardH, wallpaper: true, insets: {}, rect: wpRect, cutouts: [] };
  const effA = h.effectiveClockCenter({ position: { x: .5, y: -.1 }, defaultPos: null }, gA);
  const effW = h.effectiveClockCenter({ position: { x: .5, y: -.1 }, defaultPos: null }, gW);
  const topA = effA.y * vh - cardH / 2, topW = effW.y * vh - cardH / 2;
  assert.ok(Math.abs(topA - 2) < 0.5, `App 贴顶卡顶应≈2，实际 ${topA.toFixed(2)}`);
  assert.ok(Math.abs(topW - 2) < 0.5, `壁纸贴顶卡顶应≈2，实际 ${topW.toFixed(2)}`);
  assert.ok(Math.abs(effA.y - effW.y) < 1e-9, 'App(有 safeTop) 与壁纸(无 safeTop) 同一存档的顶部中心必须一致');
  // 无挖孔数据时不触发避让，卡顶即 2（count=0 回退语义）。
  assert.equal(effA.avoided, false, '无挖孔时不得避让');
});

test('顶部/底部预留同源与漂移守卫：JS 常量与 style.css 安卓块一致，旧值不残留', () => {
  const h = loadHelpers();
  // JS 推导：手机(≤600) dock 上沿 94 + 间隙 6 = 100；宽屏(>600) dock 上沿 81 + 6 = 87。
  for (const vw of [360, 393, 412, 600]) assert.equal(h.appDockClearFor(vw), 100, `≤600 视口 ${vw} 应得 100`);
  for (const vw of [601, 800, 1000, 1280]) assert.equal(h.appDockClearFor(vw), 87, `>600 视口 ${vw} 应得 87`);
  assert.equal(h.ANDROID_CLOCK_SAFE.dockReserve, 60);
  assert.equal(h.ANDROID_CLOCK_SAFE.dockGap, 6);
  // —— 卡片顶部下限（1.3.1 第三轮）：固定 topMin=2，不叠 safe-top；旧 topReserve/statusReserve/topGap 全删 ——
  assert.equal(h.ANDROID_CLOCK_SAFE.topMin, 2, 'JS 卡片顶部下限应为固定 2px');
  assert.equal('topReserve' in h.ANDROID_CLOCK_SAFE, false, '上一轮 topReserve 应已删除（不再有 safe-top+8）');
  assert.equal('statusReserve' in h.ANDROID_CLOCK_SAFE, false, '旧壁纸顶部常量 statusReserve 应已删除');
  assert.equal('topGap' in h.ANDROID_CLOCK_SAFE, false, '旧 App 顶部常量 topGap 应已删除');
  // androidSafeRect 顶部必须是固定 topMin；去注释后的函数体不得再引用 safeTop（卡片顶部不叠刘海 inset）。
  assert.ok(/const top=ANDROID_CLOCK_SAFE\.topMin;/.test(app), 'androidSafeRect 顶部应固定为 topMin（不叠 safeTop）');
  const rectFn = app.match(/function androidSafeRect[\s\S]*?\n\}/)[0].replace(/\/\/[^\n]*/g, '');
  assert.ok(!/safeTop/.test(rectFn), 'androidSafeRect 函数体（去注释）不得再引用 safeTop');
  assert.ok(!/wallpaper\?ANDROID_CLOCK_SAFE\.(statusReserve|topGap)/.test(app), '顶部不得再按 App/壁纸分叉取两套常量');
  assert.ok(!/statusReserve|topGap/.test(app), 'app.js 不得残留旧顶部标识符 statusReserve/topGap');
  // CSS 集中声明同一组实测常量，且 --app-dock-clear 由 --dock-top + --dock-gap 推导（默认位与钳制同源）。
  assert.ok(/body\.android\{[^}]*--dock-reserve:60px/.test(css), 'CSS 应声明 --dock-reserve:60px');
  assert.ok(/--dock-top:81px/.test(css), 'CSS 宽屏默认 --dock-top:81px');
  assert.ok(/--dock-gap:6px/.test(css), 'CSS 应声明 --dock-gap:6px');
  assert.ok(/--app-dock-clear:calc\(var\(--dock-top\)\s*\+\s*var\(--dock-gap\)\)/.test(css),
    'CSS --app-dock-clear 应由 --dock-top + --dock-gap 推导');
  assert.ok(/@media\(max-width:600px\)\s*\{\s*body\.android\s*\{\s*--dock-top:94px;\s*\}\s*\}/.test(css),
    'CSS 手机媒体查询应把 --dock-top 切到 94px');
  // 顶部不再有 CSS 变量：--top-reserve 与死变量 --clock-top 必须从规则中删除（自定义位走内联 top，默认位走 --clock-bottom）。
  // 迁移说明注释里可能提到旧变量名，故“不得存在”的断言在去注释后的 CSS 规则上判定（与本文件 cssNoComments 先例一致）。
  const cssCode = css.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/--top-reserve/.test(cssCode), 'CSS 规则不得再声明 --top-reserve（顶部下限改由 JS topMin 钳制）');
  assert.ok(!/--clock-top/.test(cssCode), 'CSS 规则不得再残留死变量 --clock-top（无任何消费方）');
  assert.ok(!/--status-reserve|--top-gap/.test(cssCode), 'CSS 规则不得残留旧顶部变量 --status-reserve/--top-gap');
  // --safe-top 仍须保留给页面控件（masthead/weather-float/toast），只是不再约束时间卡。
  assert.ok(/var\(--safe-top,0px\)/.test(cssCode), '页面控件仍可使用 --safe-top 避让刘海（不得误删注入/消费）');
  // 旧的凭空大值不得残留；androidSafeRect 必须走 appDockClearFor(vw)，不得再写死 156/104。
  assert.ok(!/appDockClear:156|dockReserve:104/.test(app), 'app.js 不得残留旧常量 156/104');
  assert.ok(/appDockClearFor\(vw\)/.test(app), 'androidSafeRect 应使用 appDockClearFor(vw)');
});

test('挖孔避让纯函数：相交判定 + 避左/避右/放不下下推 + 最近侧优先 + 不相交不动', () => {
  const h = loadHelpers();
  // 412×915 手机视口、卡 199×47（与无头实测一致），App 安全矩形左右各留 20。
  const g = geom({ vw: 412, vh: 915, cardW: 199, cardH: 47, wallpaper: false });
  const topNY = (g.rect.top + g.cardH / 2) / g.vh; // 卡贴到安全上界时的中心归一化 y

  // —— 矩形相交判定：面积相交才 true；仅边相切不算 ——
  assert.equal(h.rectsOverlap({ x: 100, y: 10, w: 40, h: 40 }, { x: 120, y: 20, w: 40, h: 40 }), true, '面积相交应为 true');
  assert.equal(h.rectsOverlap({ x: 100, y: 10, w: 40, h: 40 }, { x: 200, y: 20, w: 40, h: 40 }), false, '水平分离应为 false');
  assert.equal(h.rectsOverlap({ x: 100, y: 10, w: 40, h: 40 }, { x: 140, y: 10, w: 40, h: 40 }), false, '仅边相切（140=140）不算重叠');

  // —— 无挖孔 / 不相交：原样返回，不做任何移动（用户拖哪停哪）——
  const none = h.avoidCutouts(.5, topNY, g, [], 8);
  assert.equal(none.avoided, false);
  assert.equal(none.reason, 'no-cutout');
  assert.equal(none.x, .5);
  const noHit = h.avoidCutouts(.5, topNY, g, [{ x: 0, y: 0, w: 20, h: 20 }], 8); // 卡 x≈106.5..305.5，挖孔在 0..20
  assert.equal(noHit.avoided, false, '与挖孔不相交时不得移动');
  assert.equal(noHit.x, .5);

  // —— 左上挖孔 {24,12,104,38}：卡居中与之相交，左侧放不下 → 右移到挖孔右缘+8 ——
  const leftHole = { x: 24, y: 12, w: 104, h: 38 };
  const left = h.avoidCutouts(.5, topNY, g, [leftHole], 8);
  assert.equal(left.avoided, true);
  assert.equal(left.reason, 'shift-right', '左上挖孔应向右避让（左侧被安全区挡住）');
  const leftCardL = left.x * g.vw - g.cardW / 2;
  assert.ok(Math.abs(leftCardL - (leftHole.x + leftHole.w + 8)) < 1e-6, '右移后卡左缘应=挖孔右缘+8=136');
  assert.equal(h.rectsOverlap({ x: leftCardL, y: left.y * g.vh - g.cardH / 2, w: g.cardW, h: g.cardH }, leftHole), false, '右移后不得仍与左上挖孔相交');

  // —— 右上挖孔 {284,12,104,38}：右侧放不下 → 左移到挖孔左缘-8 ——
  const rightHole = { x: 284, y: 12, w: 104, h: 38 };
  const right = h.avoidCutouts(.5, topNY, g, [rightHole], 8);
  assert.equal(right.avoided, true);
  assert.equal(right.reason, 'shift-left', '右上挖孔应向左避让（右侧被安全区挡住）');
  const rightCardR = right.x * g.vw + g.cardW / 2;
  assert.ok(Math.abs(rightCardR - (rightHole.x - 8)) < 1e-6, '左移后卡右缘应=挖孔左缘-8=276');
  assert.equal(h.rectsOverlap({ x: right.x * g.vw - g.cardW / 2, y: right.y * g.vh - g.cardH / 2, w: g.cardW, h: g.cardH }, rightHole), false, '左移后不得仍与右上挖孔相交');

  // —— 顶部居中宽挖孔 {156,10,100,40}：左右都放不下（卡比两侧空位宽）→ 下推到挖孔底+8 ——
  const centerHole = { x: 156, y: 10, w: 100, h: 40 };
  const down = h.avoidCutouts(.5, topNY, g, [centerHole], 8);
  assert.equal(down.avoided, true);
  assert.equal(down.reason, 'push-down', '居中宽挖孔左右均放不下时应下推');
  const downCardTop = down.y * g.vh - g.cardH / 2;
  assert.ok(Math.abs(downCardTop - (centerHole.y + centerHole.h + 8)) < 1e-6, '下推后卡顶应=挖孔底+8=58');
  assert.equal(h.rectsOverlap({ x: .5 * g.vw - g.cardW / 2, y: downCardTop, w: g.cardW, h: g.cardH }, centerHole), false, '下推后不得与居中挖孔相交');

  // —— 两侧都放得下时选位移最近的一侧（窄卡 120 宽、挖孔居中偏右）——
  const gNarrow = geom({ vw: 412, vh: 915, cardW: 120, cardH: 44, wallpaper: false });
  const near = h.avoidCutouts(.5, (gNarrow.rect.top + 22) / gNarrow.vh, gNarrow, [{ x: 180, y: 12, w: 40, h: 38 }], 8);
  assert.equal(near.reason, 'shift-right', '两侧皆可时应选离原位置更近的右侧（82<94）');

  // —— 默认底部居中位（卡 y≈768..815）与顶部挖孔不相交 → 完全不动（需求：默认位置不受影响）——
  const bottomNY = (g.rect.bottom - g.cardH / 2) / g.vh;
  const bottom = h.avoidCutouts(.5, bottomNY, g, [leftHole, centerHole, rightHole], 8);
  assert.equal(bottom.avoided, false, '底部默认位不应触发挖孔避让');
  assert.equal(bottom.x, .5);
  assert.ok(Math.abs(bottom.y - bottomNY) < 1e-9, '底部默认位 y 必须原样');

  // —— 接入 effectiveClockCenter：带 cutouts 时渲染中心被避让，不带时与旧行为一致 ——
  const gCut = Object.assign({}, g, { cutouts: [centerHole] });
  const eff = h.effectiveClockCenter({ position: { x: .5, y: topNY } }, gCut);
  assert.equal(eff.avoided, true, 'effectiveClockCenter 应上报已避让');
  assert.equal(eff.avoidReason, 'push-down');
  const effPlain = h.effectiveClockCenter({ position: { x: .5, y: topNY } }, g);
  assert.equal(effPlain.avoided, false, '无 cutouts 时 effectiveClockCenter 不得避让（非安卓/旧版零变化）');
});

test('挖孔原生注入守卫：App 与壁纸两路径都取 getBoundingRects 并注入同一组 CSS 变量', () => {
  const main = fs.readFileSync(path.join(root, 'android', 'java', 'com', 'skypond', 'koipond', 'MainActivity.java'), 'utf8');
  const wall = fs.readFileSync(path.join(root, 'android', 'java', 'com', 'skypond', 'koipond', 'PondWallpaperService.java'), 'utf8');
  // 共享助手：变量名清单 --cutout-count 与 --cutout-i-x/y/w/h，坐标经 density 换算、offset 校正。
  assert.ok(/--cutout-count/.test(pondWeb), 'PondWeb 应注入 --cutout-count');
  for (const k of ['x', 'y', 'w', 'h']) {
    assert.ok(new RegExp("--cutout-'\\+i\\+'-" + k).test(pondWeb), `PondWeb 应注入 --cutout-i-${k}`);
  }
  assert.ok(/buildCutoutJs\(/.test(main), 'MainActivity 应调用 PondWeb.buildCutoutJs');
  assert.ok(/getBoundingRects\(\)/.test(main), 'App 路径应经 DisplayCutout.getBoundingRects() 取真实挖孔矩形');
  assert.ok(/getWaterfallInsets\(\)/.test(main), 'App 路径应叠加曲面屏瀑布流 inset（有余力时）');
  assert.ok(/buildCutoutJs\(/.test(wall), '壁纸路径应调用 PondWeb.buildCutoutJs');
  assert.ok(/getDefaultDisplay\(\)/.test(wall), '壁纸无 Activity，应经 WindowManager.getDefaultDisplay() 取默认 Display');
  assert.ok(/\.getCutout\(\)/.test(wall), '壁纸应在默认 Display 上取 getCutout()');
  assert.ok(/getBoundingRects\(\)/.test(wall), '壁纸路径应取 getBoundingRects()');
  // 网页侧读取器与避让纯函数必须存在且被渲染管线调用。
  assert.ok(/function clockCutouts\(\)/.test(app), 'app.js 应有 clockCutouts 读取器');
  assert.ok(/function avoidCutouts\(/.test(app), 'app.js 应有 avoidCutouts 纯函数');
  assert.ok(/avoidCutouts\(raw\.x,raw\.y/.test(app), 'effectiveClockCenter 应在钳制前调用 avoidCutouts');
  assert.ok(/cutouts:clockCutouts\(\)/.test(app), 'clockGeom/clockAdjustGeom 应携带 cutouts');
});

test('自动吸附：24 CSS px 内命中最近候选，远离候选则停在松手位置', () => {
  const h = loadHelpers();
  const g = geom();
  const cands = h.clockSnapCandidates(g.vw, g.vh, g.cardW, g.cardH, g.rect);
  assert.ok(cands.length >= 7, '候选至少含底边中线/左下/右下/左上/右上/左右边中点');
  const bottomCenter = cands.find(c => c.id === 'bottom-center');
  const bottomLeft = cands.find(c => c.id === 'bottom-left');
  assert.ok(bottomCenter && bottomLeft);
  // 距底边中线候选 10px（<24）→ 吸附。
  const near = h.snapClockCenter(bottomCenter.x, bottomCenter.y + 10 / g.vh, g.vw, g.vh, cands, 24);
  assert.equal(near.id, 'bottom-center');
  approx(near.x, bottomCenter.x); approx(near.y, bottomCenter.y);
  // 距左下候选 15px（<24）→ 吸附到左下（最近）。
  const nearBL = h.snapClockCenter(bottomLeft.x + 15 / g.vw, bottomLeft.y, g.vw, g.vh, cands, 24);
  assert.equal(nearBL.id, 'bottom-left');
  // 屏幕中部远离所有候选 → 不吸附，坐标原样返回。
  const far = h.snapClockCenter(.5, .5, g.vw, g.vh, cands, 24);
  assert.equal(far.id, null);
  approx(far.x, .5); approx(far.y, .5);
  // 阈值边界：恰好 24px 仍算命中（<=），25px 不命中。
  const atEdge = h.snapClockCenter(bottomCenter.x, bottomCenter.y + 24 / g.vh, g.vw, g.vh, cands, 24);
  assert.equal(atEdge.id, 'bottom-center');
  const overEdge = h.snapClockCenter(bottomCenter.x, bottomCenter.y + 25 / g.vh, g.vw, g.vh, cands, 24);
  assert.equal(overEdge.id, null);
});

test('跨视口归一化一致：同一归一化坐标在 360×800 / 412×915 / 800×1280 下中心比例一致（±2%）', () => {
  const h = loadHelpers();
  const target = { x: .5, y: .45 };
  for (const [vw, vh] of [[360, 800], [412, 915], [800, 1280]]) {
    const g = geom({ vw, vh });
    const eff = h.effectiveClockCenter({ position: target, defaultPos: null }, g);
    assert.ok(Math.abs(eff.x - target.x) <= .02, `${vw}×${vh} x 比例偏差超 2%`);
    assert.ok(Math.abs(eff.y - target.y) <= .02, `${vw}×${vh} y 比例偏差超 2%`);
    assert.equal(eff.source, 'position');
  }
});

test('渲染优先级：position > defaultPos > 内置默认', () => {
  const h = loadHelpers();
  const g = geom();
  assert.equal(h.effectiveClockCenter({ position: { x: .3, y: .3 }, defaultPos: { x: .7, y: .7 } }, g).source, 'position');
  assert.equal(h.effectiveClockCenter({ position: null, defaultPos: { x: .7, y: .7 } }, g).source, 'defaultPos');
  assert.equal(h.effectiveClockCenter({ position: null, defaultPos: null }, g).source, 'builtin');
  assert.equal(h.effectiveClockCenter({}, g).source, 'builtin');
});

test('设为默认 → 恢复默认闭环；长按清除后恢复默认回到内置底部居中', () => {
  const h = loadHelpers();
  // 拖动后当前 position=(.4,.4)，设为默认：defaultPos 记住，position 保留。
  let layout = h.defaultClockLayout();
  layout = h.setDefaultPos(layout, { x: .4, y: .4 });
  assert.deepEqual(layout.defaultPos, { x: .4, y: .4 });
  assert.equal(layout.position, null, 'setDefaultPos 只写 defaultPos，不擅自改 position');
  // 恢复默认：position 回到 defaultPos 的副本。
  layout = h.restorePosition(layout);
  assert.deepEqual(layout.position, { x: .4, y: .4 });
  // 长按清除：两个字段都清空（卡片回到内置底部居中）。
  layout = h.clearDefaultPos();
  assert.deepEqual(layout, { position: null, defaultPos: null });
  // 清除后再点「恢复默认」：position 仍为 null，渲染来源回到 builtin。
  layout = h.restorePosition(layout);
  assert.equal(layout.position, null);
  const eff = h.effectiveClockCenter(layout, geom());
  assert.equal(eff.source, 'builtin');
  approx(eff.x, .5);
});

test('安卓壳两个入口 URL 都显式带 android=1（App 与壁纸），不靠 UA', () => {
  assert.ok(/INDEX \+ "\?android=1" \+ \(mode == null \? "" : "&mode=" \+ mode\)/.test(pondWeb),
    'PondWeb.create 应给 App（无 mode）与壁纸（mode=wallpaper）统一追加 android=1');
  assert.ok(!/userAgent|getUserAgent/i.test(pondWeb), '安卓判定不得依赖 UA');
});

test('网页用 android=1 或 window.PondHost 判定安卓；设置面板时间位置为一行说明+「调整位置」按钮，且无画布', () => {
  assert.ok(/new URLSearchParams\(location\.search\)\.get\('android'\)==='1'\|\|!!window\.PondHost/.test(app),
    '应使用显式 android=1 信号并以 window.PondHost 兜底');
  assert.ok(/if\(androidHost\)document\.body\.classList\.add\('android'\)/.test(app),
    '安卓时给 body 加 android 类作为样式作用域');
  // 时间位置设置行必须仅在 androidHost 为真时渲染，且是「说明 + 调整位置按钮」的一行式。
  const headIdx = app.indexOf('${androidHost?`<div class="setting-row android-clock-head"');
  assert.ok(headIdx >= 0, '时间位置设置行必须仅在 androidHost 为真时渲染');
  const tailIdx = app.indexOf('画面品质', headIdx);
  assert.ok(tailIdx > headIdx, '时间位置行后应紧跟画面品质设置行');
  const block = app.slice(headIdx, tailIdx);
  assert.ok(block.includes('id="clock-adjust-open"'), '应有 #clock-adjust-open 调整位置按钮');
  assert.ok(block.includes('调整位置'), '按钮文案为「调整位置」');
  assert.ok(block.includes("`:''}"), '安卓三元应正常闭合');
  // 被否掉的预览画布/手机框/虚线/代理卡不得再出现在设置面板。
  for (const banned of ['clock-preview', 'android-clock-editor', 'clock-preview-canvas', 'clock-preview-proxy',
    'android-clock-preview', 'android-clock-proxy', 'drawClockPreview']) {
    assert.ok(!block.includes(banned), `设置面板不应再出现画布相关节点/逻辑：${banned}`);
  }
  // 全文件也不应残留画布实现（死代码清零）。
  for (const banned of ['id="clock-preview"', 'android-clock-editor', 'drawClockPreview', 'positionClockProxy',
    'initClockEditor', 'android-clock-proxy', 'android-clock-preview']) {
    assert.ok(!app.includes(banned), `app.js 不应残留画布死代码：${banned}`);
  }
});

test('安卓设置不再渲染「右上角信息卡片」开关，但 Win/网页模板仍保留该项', () => {
  assert.ok(/\.filter\(\(\[k\]\)=>!androidHost\|\|k!=='weatherFloat'\)/.test(app),
    '应在安卓端过滤掉 weatherFloat 开关，且非安卓不过滤');
  assert.ok(/\['weatherFloat','右上角信息卡片'/.test(app),
    'Win/网页仍需保留 weatherFloat 开关定义（不能从模板删除）');
});

test('安卓初始化：创建 #android-time-card 并移动时钟/日期/农历，新卡恒显且与 weatherFloat 解耦', () => {
  const mount = app.match(/if\(androidHost\)\{[\s\S]*?applyClockLayout\(\);\s*\}/);
  assert.ok(mount, '找不到安卓初始化挂载块');
  const body = mount[0];
  assert.ok(/createElement\('div'\)/.test(body) && /card\.id='android-time-card'/.test(body), '应创建 id=android-time-card 的新卡');
  assert.ok(/dateWrap\.appendChild\(calEl\)/.test(body) && /dateWrap\.appendChild\(lunarEl\)/.test(body), '应移动 #calendar/#lunar');
  assert.ok(/card\.appendChild\(clockEl\)/.test(body) && /pondEl\.appendChild\(card\)/.test(body), '应把 #clock 与日期容器挂进新卡');
  assert.ok(!/clockEl\.hidden=!settings\.weatherFloat/.test(app), '不得把新卡/时钟显隐绑到 weatherFloat');
  assert.ok(/function renderWeatherFloat\(\)\{const el=\$\('#weather-float'\);if\(!el\)return;el\.hidden=!settings\.weatherFloat;\}/.test(app),
    'renderWeatherFloat 应只管理旧卡片 hidden');
});

test('App↔壁纸同步与持久化：外部存档到达后重新应用布局，defaults/readSettings 走新结构', () => {
  assert.ok(/readSettings\(s\.settings\);applyClockLayout\(\)/.test(app), 'applyExternalSave 读取同步设置后应调用 applyClockLayout');
  assert.ok(/clockLayout:defaultClockLayout\(\)/.test(app), 'defaults 应带 clockLayout 默认结构');
  assert.ok(/settings\.clockLayout=normalizeClockLayout\(src\.clockLayout\)/.test(app), 'readSettings 应规范化新结构');
  assert.ok(!/src\.clockPosition/.test(app), '不得再读取旧 clockPosition（旧值静默兜底，不迁移）');
  assert.ok(/settings\.clockLayout\.position=\{x:snapped\.x,y:snapped\.y\}/.test(app), '拖动松手应写入 position 并持久化/广播');
});

test('调整模式 DOM：index.html 静态操作条恰有 恢复默认/设为默认/完成 三按钮 + 状态行，默认隐藏', () => {
  const barMatch = html.match(/<div class="clock-adjust-wrap" id="clock-adjust-bar"[\s\S]*?<\/div>\s*<\/div>/);
  assert.ok(barMatch, 'index.html 应有 #clock-adjust-bar 操作条');
  const bar = barMatch[0];
  const ids = [...bar.matchAll(/<button[^>]*id="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(ids, ['clock-restore-default', 'clock-set-default', 'clock-done'],
    '操作条只能有 恢复默认/设为默认/完成 三个按钮（不得加第四个开关）');
  assert.ok(bar.includes('id="clock-layout-state"'), '应有轻反馈状态行 #clock-layout-state');
  assert.ok(bar.includes('恢复默认') && bar.includes('设为默认') && bar.includes('完成'), '三按钮文案齐全');
  // 默认隐藏（全局规则，保证非安卓也不可见）、进入调整模式才显示（CSS 控制，不依赖 hidden 属性）。
  assert.ok(/\.clock-adjust-wrap\{display:none/.test(css), '操作条全局默认 display:none（非安卓也隐藏）');
  assert.ok(/body\.android\.clock-adjusting \.clock-adjust-wrap\{display:flex/.test(css), '安卓调整模式下 display:flex');
});

test('调整模式互斥：投喂被 clockAdjusting 拦截，dock/提示隐藏，卡片仅调整模式可拖', () => {
  // 投喂主路径与壁纸宿主入口都要在调整模式早退。
  assert.ok(/function feedAt\(x,y\)\{if\(clockAdjusting\)return/.test(app), 'feedAt 顶部应在调整模式直接返回');
  assert.ok(/window\.pondTap=\(x,y\)=>\{\s*if\(clockAdjusting\)return;/.test(app), 'pondTap 顶部应在调整模式直接返回');
  // CSS：调整模式隐藏原 dock 与投喂提示；卡片平时 pointer-events:none，调整时 auto + touch-action:none。
  assert.ok(/body\.android\.clock-adjusting \.bottom-ui>\.pond-hint,[\s\S]*?body\.android\.clock-adjusting \.bottom-ui>\.dock\{display:none;\}/.test(css),
    '调整模式应隐藏 .pond-hint 与 .dock');
  assert.ok(/body\.android\.clock-adjusting \.pond-meta\{display:none;\}/.test(css),
    '调整模式应额外隐藏统计行 .pond-meta，避免卡片拖到最低位时与其重叠');
  assert.ok(/body\.android\.clock-adjusting #android-time-card\{pointer-events:auto;touch-action:none/.test(css),
    '调整模式卡片应 pointer-events:auto 且 touch-action:none');
  const baseCard = css.match(/body\.android #android-time-card\{([\s\S]*?)\}/);
  assert.ok(baseCard && /pointer-events:none/.test(baseCard[1]), '非调整模式卡片必须保持 pointer-events:none（不挡投喂）');
  // 调整模式禁用右侧诗句点击，避免误触。
  assert.ok(/body\.android\.clock-adjusting \.verse\{pointer-events:none;\}/.test(css), '调整模式应禁用诗句点击');
});

test('进入/退出调整模式：关设置面板、切 body 类、绑定完成按钮；非安卓/壁纸不进入', () => {
  assert.ok(/function enterClockAdjust\(\)\{\s*if\(!androidHost\|\|wallpaperMode\)return;/.test(app),
    'enterClockAdjust 应仅安卓 App 可进入（非安卓/壁纸早退）');
  assert.ok(/if\(dialog\.open\)dialog\.close\(\);/.test(app), '进入时应关闭设置面板');
  assert.ok(/document\.body\.classList\.add\('clock-adjusting'\)/.test(app), '进入应加 body.clock-adjusting');
  assert.ok(/function exitClockAdjust\(\)\{[\s\S]*?document\.body\.classList\.remove\('clock-adjusting'\)/.test(app),
    '退出应移除 body.clock-adjusting');
  assert.ok(/\$\('#clock-done'\)\?\.addEventListener\('click',exitClockAdjust\)/.test(app), '完成按钮应绑定 exitClockAdjust');
  // 设置面板「调整位置」按钮经事件委托进入（动态渲染也能点）。
  assert.ok(/closest\('#clock-adjust-open'\)/.test(app) && /if\(b\)enterClockAdjust\(\)/.test(app),
    '应通过委托监听 #clock-adjust-open 并进入调整模式');
});

test('卡片拖动交互：pointer events + 指针捕获 + 24px 吸附 + 松手写 position；长按设默认清除', () => {
  assert.ok(/card\.addEventListener\('pointerdown',onClockCardDown\)/.test(app), '卡片应监听 pointerdown');
  assert.ok(/card\.addEventListener\('pointermove',onClockCardMove\)/.test(app), '卡片应监听 pointermove');
  assert.ok(/card\.addEventListener\('pointerup',onClockCardUp\)/.test(app), '卡片应监听 pointerup');
  assert.ok(/card\.setPointerCapture\(e\.pointerId\)/.test(app), '拖动应捕获指针，滑出卡片不丢事件');
  assert.ok(/snapClockCenter\(n\.x,n\.y,g\.vw,g\.vh,cands,ANDROID_CLOCK_SAFE\.snapPx\)/.test(app), '松手应按 24px 阈值吸附');
  assert.ok(/setTimeout\(\(\)=>\{ed\.lpFired=true;clearClockDefault\(\);\},550\)/.test(app), '长按「设为默认」550ms 应清除 defaultPos');
  assert.ok(/function clearClockDefault\(\)\{[\s\S]*?clearDefaultPos\(\)/.test(app), '长按清除应走 clearDefaultPos 并回到内置默认');
  // 操作条只有三个按钮（index.html 已断言），app.js 不应再出现旧的编辑器两按钮块。
  assert.ok(!/id="android-clock-editor"/.test(app), '不应再渲染旧编辑器容器');
  // 长按「设为默认」是文档化手势：操作条必须禁掉文字选择，否则 vivo 真机会弹出「复制/分享/…」选区菜单盖住操作条。
  assert.ok(/body\.android \.clock-adjust-actions,body\.android \.clock-adjust-actions \.adjust-btn\{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;\}/.test(css),
    '调整操作条应禁用文字选择/长按呼出菜单');
});

test('样式：默认底中定位 + 调整模式样式齐全，全部限定 body.android，且无画布/五档残留', () => {
  assert.ok(/body\.android #android-time-card\{left:50%;bottom:var\(--clock-bottom\);transform:translateX\(-50%\)/.test(css),
    '应有内置默认底中定位规则');
  // 底部缩窄后，投喂提示语/统计行必须上移到卡片上方，避免与贴 Dock 的卡片重叠（三视口无头断言另查实际矩形）。
  assert.ok(/body\.android:not\(\.wallpaper\):not\(\.clock-adjusting\) \.bottom-ui>\.pond-hint\{margin-bottom:calc\(var\(--card-h\)\s*\+\s*14px\);\}/.test(css),
    'App 非调整模式提示语应经 margin-bottom 上移到卡片上方');
  assert.ok(/body\.android:not\(\.wallpaper\):not\(\.clock-adjusting\) \.pond-meta\{bottom:calc\(var\(--app-dock-clear\)\s*\+\s*var\(--card-h\)\s*\+\s*var\(--hint-h\)\s*\+\s*16px\);\}/.test(css),
    '统计行应经 bottom calc 上移到提示语上方');
  assert.ok(/body\.android\.android-info-yield:not\(\.clock-adjusting\)[^{]*\{display:none;\}/.test(css),
    '应有自定义低位重叠时信息行让位（.android-info-yield）规则');
  for (const sel of ['.clock-adjust-wrap', '.clock-adjust-actions', '.clock-adjust-hint', '#clock-set-default']) {
    assert.ok(css.includes(sel), `缺少调整模式样式 ${sel}`);
  }
  assert.ok(/@media\(max-width:360px\)[\s\S]*?clock-adjust-actions/.test(css), '应有窄屏操作条适配');
  // 画布/五档旧样式必须清零。
  for (const banned of ['.android-clock-preview', '.android-clock-proxy', '.android-clock-editor', 'clock-pos-', '#clock-position']) {
    assert.ok(!css.includes(banned), `不应残留旧画布/五档样式：${banned}`);
  }
  // 调整模式相关选择器都限定在 body.android 下，避免污染 Win/网页；唯一例外是全局默认隐藏规则
  // （.clock-adjust-wrap{display:none} 必须对所有端生效，才能保证非安卓完全不可见）。
  const cssNoComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const selectors = [...cssNoComments.matchAll(/([^{}]*clock-adjust[^{}]*)\{/g)].map(m => m[1].trim());
  assert.ok(selectors.length >= 4, '应有多条调整模式样式');
  for (const sel of selectors) {
    if (sel === '.clock-adjust-wrap') continue; // 全局隐藏兜底，允许不带 body.android
    assert.ok(sel.includes('body.android'), `调整模式选择器未限定安卓作用域：${sel}`);
  }
});

test('样式：安卓整体隐藏旧信息卡（含壁纸 !important 特判），新卡为同款毛玻璃材质', () => {
  assert.ok(/body\.android \.weather-float,[\s\S]*?body\.android\.wallpaper \.weather-float\{display:none!important\}/.test(css),
    '安卓（含壁纸）应整体 display:none 旧信息卡，且壁纸选择器带 !important 与足够特异性');
  const hideSelectors = [...css.matchAll(/([^{}]*\.weather-float[^{}]*)\{display:none!important\}/g)].map(m => m[1]);
  assert.ok(hideSelectors.length >= 1, '应至少有一条隐藏旧卡的 !important 规则');
  for (const sel of hideSelectors) {
    // 1.3.3：Windows/网页精简形态会隐藏卡内子项（节气/寄语/位置等），允许 body:not(.android) 作用域；
    // 但“隐藏整张卡本身”的选择器仍必须限定安卓作用域（或明确非安卓）。
    assert.ok(sel.includes('body.android') || sel.includes('body:not(.android)'), `隐藏选择器必须限定平台作用域：${sel.trim()}`);
    for (const part of sel.split(',')) {
      if (/\.weather-float\s*$/.test(part.trim())) {
        assert.ok(part.includes('body.android'), `隐藏整张旧卡的选择器必须限定安卓作用域：${part.trim()}`);
      }
    }
  }
  const cardRule = css.match(/body\.android #android-time-card\{([\s\S]*?)\}/);
  assert.ok(cardRule, '缺少 body.android #android-time-card 规则');
  const body = cardRule[1];
  assert.ok(/backdrop-filter:blur\(10px\)/.test(body), '新卡应有毛玻璃 backdrop-filter');
  assert.ok(/#eef1dfc4/.test(body), '新卡应沿用原卡半透明底色');
  assert.ok(/border-radius:14px/.test(body), '新卡应有圆角');
  assert.ok(/box-shadow:0 6px 24px/.test(body), '新卡应沿用原卡阴影');
  assert.ok(/pointer-events:none/.test(body), '新卡默认纯展示，不得拦截池塘点击（调整模式另开）');
  assert.ok(/@media\(max-width:360px\)[\s\S]*?#android-time-card/.test(css), '应有 360dp 以下窄屏适配');
});

test('旧信息卡数据节点仍保留在 index.html，隐藏后天气/节气/寄语逻辑不会空引用', () => {
  for (const id of ['weather-float', 'weather-symbol', 'temperature', 'weather-location', 'weather-note',
    'solar-term', 'daily-quote', 'wf-gear', 'calendar', 'lunar', 'clock']) {
    assert.ok(html.includes(`id="${id}"`), `index.html 应保留 #${id}（仅安卓运行时隐藏/移动，不删节点）`);
  }
});

test('回归：clockEditor 必须在安卓挂载块首次 applyClockLayout() 之前声明（防 TDZ 中断顶层）', () => {
  // 曾出现 let clockEditor 声明在文件后部，而安卓挂载块在顶层首次调用 applyClockLayout()→
  // updateClockEditorState() 读取它，触发 "Cannot access 'clockEditor' before initialization"，
  // 导致整个 app.js 顶层中断（时钟停在 00:00、设置按钮事件未绑定、面板打不开）。
  const decls = [...app.matchAll(/let\s+clockEditor\s*=/g)];
  assert.equal(decls.length, 1, 'clockEditor 应只声明一次（前移到挂载块之前，不得在后部重复声明）');
  const declAt = app.indexOf('let clockEditor');
  const firstCall = app.indexOf('applyClockLayout();');
  assert.ok(declAt >= 0 && firstCall >= 0, '应能找到声明与首次调用');
  assert.ok(declAt < firstCall, `声明位置(${declAt})必须早于首次顶层调用(${firstCall})，否则撞 TDZ`);
  // updateClockEditorState 在编辑器尚未初始化时必须安全返回（首次挂载时 clockEditor=null）。
  const upd = app.match(/function updateClockEditorState\(\)\{([\s\S]*?)\n\}/);
  assert.ok(upd, '应有 updateClockEditorState');
  assert.ok(/const ed=clockEditor;if\(!ed\)return/.test(upd[1]), '未初始化时应 if(!ed)return 安全退出');
});
