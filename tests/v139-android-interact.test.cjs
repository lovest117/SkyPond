// 1.3.3 安卓三态互动专项：投喂/撩拨/落花循环、安卓落花预算降载、月亮触控热区、旧词残留守卫、时钟/既有行为不回归。
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../core.js');
const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const sceneSrc = fs.readFileSync(path.join(root, 'scene.js'), 'utf8');
const coreSrc = fs.readFileSync(path.join(root, 'core.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const context = { window: { PondCore: core }, ImageData: class { constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); } } };
vm.runInNewContext(fs.readFileSync(path.join(root, 'art.js'), 'utf8'), context);
vm.runInNewContext(sceneSrc, context);
const { PondScene } = context.window.PondScene;

const BASE = { weather: 'sunny', night: false, moonPhase: 'full', rainAmount: 0, snowAmount: 0, turtles: false, crabs: false, butterflies: false, silverCarp: false, dayPhase: 'noon' };
function makePond(seed = 11, androidBudget = false) {
  let s = seed; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const R = { drops: [], imageToScreen: (x, y) => [x, y], drop(...a) { this.drops.push(a); } };
  const fish = [core.createFish(0, rnd), core.createFish(1, rnd)];
  const sim = new core.PondSimulation(fish, 1672, 941, rnd, [], false);
  const scene = new PondScene(R, sim, rnd); scene.layout(1672, 941);
  scene.androidBudget = androidBudget;
  scene.floaters = []; scene.turtles = []; scene.crabs = []; scene.butterflies = []; scene.dragonflies = [];
  return { scene, R, sim, rnd };
}
const tick = (scene, seconds, over = {}) => { const n = Math.max(1, Math.ceil(seconds * 30)); for (let i = 0; i < n; i++) scene.update(1 / 30, { ...BASE, ...over }); };

test('安卓落花预算：默认 3–4 片、活跃上限 16、水纹上限 18、生命周期更短；桌面默认值未变', () => {
  const { scene } = makePond(7, true);
  const res = scene.sprinklePetals(800, 420);
  assert.ok(res.count >= 3 && res.count <= 4, `安卓默认片数 3–4，实际 ${res.count}`);
  assert.equal(res.total, res.count);
  assert.equal(res.rippleMax, 18, '安卓水纹上限 18');
  assert.equal(res.max, 16, '安卓活跃花瓣上限 16');
  assert.ok(scene.sprinkle.length <= 16, '安卓并发花瓣上限 16');
  for (const p of scene.sprinkle) {
    assert.ok(p.life >= 4.6 && p.life <= 7.2, '安卓生命周期 4.6–7.2s，短于桌面 6.4–9.8s');
  }
  // 桌面默认常量保持 Windows 1.3.8 已验收值：24 / 36。
  assert.match(sceneSrc, /this\.sprinkleMax = 24;/, '桌面并发上限仍为 24');
  assert.match(sceneSrc, /this\.petalRippleMax = 36;/, '桌面水纹上限仍为 36');
  const desktop = makePond(7, false).scene;
  const dres = desktop.sprinklePetals(800, 420);
  assert.ok(dres.count >= 3 && dres.count <= 6, '桌面默认仍 3–6 片');
  assert.equal(dres.rippleMax, 36);
});

test('安卓落花俯视原位：落点附近散开、不从顶部落下；水纹围绕各自落点', () => {
  const { scene } = makePond(3, true);
  const click = [500, 380];
  const res = scene.sprinklePetals(click[0], click[1]);
  assert.equal(res.clicked, true);
  for (const p of scene.sprinkle) {
    assert.ok(Math.abs(p.tx - click[0]) <= 55 * scene.scale, '落点 x 在点击点附近');
    assert.ok(Math.abs(p.ty - click[1]) <= 38 * scene.scale, '落点 y 在点击点附近');
    assert.ok(Math.abs(p.x - click[0]) <= 62 * scene.scale && Math.abs(p.y - click[1]) <= 46 * scene.scale, '初始位置即点击点附近');
    assert.ok(p.y > 0 && p.x > 0, '绝不从屏幕顶部/边缘外落入');
  }
  // 走完触水阶段，水纹围绕落点，不做触点大涟漪。
  scene.sprinkle.forEach((p, i) => { p.delay = 0; p.appear = .08 + i * .04; p.impactDur = .16; });
  tick(scene, .5);
  for (const r of scene.petalRipples) assert.ok(Math.hypot(r.x - click[0], r.y - click[1]) <= 80, '小水纹围绕各自落点');
  assert.ok(scene.petalRipples.length <= 18, '安卓水纹不超上限');
});

test('月亮触控热区：仅夜间有月命中；白天/星夜无月不触发；预算档略宽但不覆盖大片水面', () => {
  // 夜间有月（桌面档）
  let p = makePond(5, false);
  p.scene.update(1 / 30, { ...BASE, night: true, moonPhase: 'full' });
  const [mx, my] = p.scene.moonAt;
  assert.equal(p.scene.moonOn, true);
  const rmDesktop = Math.max(40, 62 * p.scene.scale);
  assert.ok(p.scene.moonHit(mx + rmDesktop * .8, my - rmDesktop * .3), '热区内命中');
  assert.ok(!p.scene.moonHit(mx + rmDesktop * 1.6, my), '热区外不命中');
  assert.ok(rmDesktop <= Math.max(40, 62 * 1.12), '桌面热区受控，不覆盖大片水面');
  // 安卓预算档热区略放宽到适合手指，但仍受控
  p = makePond(5, true);
  p.scene.update(1 / 30, { ...BASE, night: true, moonPhase: 'full' });
  const rmAndroid = Math.max(56, 76 * p.scene.scale);
  assert.ok(p.scene.moonHit(mx + rmAndroid * .85, my - rmAndroid * .3), '安卓热区内命中');
  assert.ok(!p.scene.moonHit(mx + rmAndroid * 1.7, my), '安卓热区外不命中');
  assert.ok(rmAndroid <= Math.max(56, 76 * 1.12), '安卓热区受控');
  // 白天：绝不命中
  p = makePond(5, true);
  p.scene.update(1 / 30, { ...BASE, night: false, moonPhase: 'full' });
  assert.equal(p.scene.moonHit(mx, my), false);
  // 星夜无月：绝不命中
  p = makePond(5, true);
  p.scene.update(1 / 30, { ...BASE, night: true, moonPhase: 'none' });
  assert.equal(p.scene.moonHit(mx, my), false);
});

test('旧词残留守卫：用户可见代码行无「惊扰/驱赶/撒花瓣/我的锦鲤」；诗句与注释豁免', () => {
  // 截取 VERSES 数组范围（诗句里合法出现「观鱼」），其余行做旧词扫描。
  const vStart = app.indexOf('const VERSES=[');
  const vEnd = app.indexOf('];', vStart);
  const verses = app.slice(vStart, vEnd);
  const lines = app.split('\n').filter(l => {
    const i = app.indexOf(l);
    return i < vStart || i > vEnd;
  });
  const bad = ['惊扰', '驱赶', '撒花瓣', '我的锦鲤'];
  for (const line of lines) {
    const code = line.trim();
    if (code.startsWith('//') || code.startsWith('*')) continue; // 注释豁免
    for (const w of bad) assert.ok(!line.includes(w), `用户可见代码行残留旧词「${w}」：${line.trim()}`);
  }
  // 「观鱼」旧互动称只允许出现在诗句数组内与既有「全屏观鱼」入口标签里；交互方式旧称不得再用。
  for (const line of lines) {
    const code = line.trim();
    if (code.startsWith('//') || code.startsWith('*')) continue;
    const stripped = line.replaceAll('全屏观鱼', '');
    assert.ok(!stripped.includes('观鱼'), `UI 代码行不得残留「观鱼」旧称：${code}`);
  }
  // 三态两字文案与图标齐全
  for (const w of ['投喂', '撩拨', '落花']) assert.ok(app.includes(`'${w}'`), `缺三态文案「${w}」`);
  assert.ok(app.includes("iconId:'feed'") && app.includes("iconId:'ripple'") && app.includes("iconId:'petal'"), '三态线性图标齐全');
});

test('既有安卓行为不回归：时间卡去窗格/五档位置、声音块、锁屏与录屏区块接线保留', () => {
  // 时间卡：安卓去窗格只留文字，五档位置常量与调整接线未被删除。
  assert.ok(app.includes('android-time-card'), '安卓时间卡节点保留');
  assert.ok(app.includes('androidClockDefault') || app.includes('defaultPos'), '时间位置默认/档位常量保留');
  assert.ok(app.includes('clock-adjust-open'), '时间位置调整入口保留');
  // 声音设置与无关功能未被删：安卓设置模板仍含音量/水声/音乐/白噪/互动水声。
  const rStart = app.indexOf('function renderSettings(){');
  const androidTpl = app.slice(rStart, app.indexOf(':desktopSettingsHtml();', rStart));
  for (const id of ['volume', 'water-type', 'music', 'noise-type']) assert.ok(androidTpl.includes(`id="${id}"`), `安卓设置页保留 #${id}`);
  assert.ok(androidTpl.includes('data-sound="sfx"'), '互动水声开关保留');
  assert.ok(app.includes('${androidHost&&window.PondHost?lockscreenBlockHtml():\'\'}'), '锁屏区块保留');
  assert.ok(app.includes('${androidHost&&window.PondHost?loopBlockHtml():\'\'}'), '录屏区块保留');
  // core.js 三态归一导出
  assert.ok(coreSrc.includes('normalizeInteract'), 'core.js 仍导出 normalizeInteract');
});

test('code21 修复：声音下拉不裁字；面板重开回顶；toast 避让铭牌；次要按钮单行；调试开关已移除', () => {
  // 水声/音乐/白噪下拉：4 字选项 + 原生箭头需放得下，不得被裁；窄屏/横屏随 sound-ctl 换行。
  assert.ok(css.includes('body.android .sound-ctl select{min-width:112px;width:auto;padding:10px 10px;white-space:nowrap}'), '安卓声音下拉留足宽度，4 字选项不被原生箭头裁切');
  assert.ok(css.includes('body.android .sound-ctl{gap:10px;flex-wrap:wrap}'), '声音控件允许换行，不挤压滑杆');
  // 关闭后重开设置面板必须回顶（dialog 是滚动容器），不能停在中段裁掉第一行。
  assert.ok(app.includes('dialog.scrollTop=0'), 'openPanel/close 时把滚动位置重置为 0');
  assert.ok(app.includes('requestAnimationFrame(()=>{dialog.scrollTop=0'), 'showModal 后帧兜底回顶');
  assert.ok(app.includes('setTimeout(()=>{dialog.scrollTop=0'), '短延时兜底回顶，防 WebView 恢复上次滚动');
  // toast 避让铭牌：横屏不命中窄屏 206px 规则，需安卓专用规则落到铭牌下方；竖屏保留 206px。
  assert.ok(css.includes('body.android #toast{top:calc(100px + var(--safe-top,0px));z-index:6}'), '安卓 toast 横屏落到铭牌下方，不被 .masthead 压住');
  assert.ok(css.includes('@media(max-width:600px){body.android #toast{top:calc(206px + var(--safe-top,0px))}}'), '安卓竖屏 toast 保留 206px 位置');
  // 次要按钮（换一句/调整位置等）竖/横屏单行，不挤压左列文案。
  assert.ok(css.includes('body.android .setting-row .secondary{white-space:nowrap;flex-shrink:0}'), '安卓设置次要按钮单行，不换行挤压文案');
  // 发版前必办：PondWeb.java 不得再开 WebView 远程调试，源码无调试开关残留。
  const pondWeb = fs.readFileSync(path.join(root, 'android/java/panda/skypond/app/PondWeb.java'), 'utf8');
  assert.ok(!pondWeb.includes('setWebContentsDebuggingEnabled(true)'), '最终包不得开启 WebContents 远程调试');
  assert.ok(!/TODO\(发版前移除\)/.test(pondWeb), '调试开关 TODO 注释已随开关一并移除');
});

test('安卓对抗整改：铭牌归位/朱印恢复/沉浸退出去桌面化/触控热区统一', () => {
  assert.ok(css.includes('body.android .masthead{top:calc(10px + var(--safe-top,0px));'), '安卓铭牌回到顶部安全区，不再压到 172px 偏下');
  assert.ok(css.includes('body.android .zen-exit kbd.zen-esc{display:none}'), '安卓沉浸退出隐藏 Esc 字样');
  assert.ok(css.includes('body.android .zen-exit[hidden]{display:none!important}'), '非沉浸态退出胶囊被显式隐藏，不露在 Dock 边缘');
  assert.ok(css.includes('body.android .zen-exit{'), '安卓沉浸退出为手机触控胶囊（避让底部安全区/手势条）');
  assert.ok(html.includes('class="zen-esc"'), 'Esc kbd 独立类，便于安卓隐藏');
  assert.ok(css.includes('body.android .dock-button.compact{min-height:48px}') && css.includes('body.android .interact-pill{min-height:48px}'), '安卓触控热区 ≥48dp');
  assert.ok(!css.includes('body.android .dialog-footer{display:none}'), '安卓不 blanket 隐藏四时面板的 Open-Meteo 来源说明 footer');
  const rStart = app.indexOf('function renderSettings(){');
  const androidTpl = app.slice(rStart, app.indexOf(':desktopSettingsHtml();', rStart));
  for (const w of ['Esc', '空格', '全屏观鱼', 'fullscreen', 'dialog-footer']) assert.ok(!androidTpl.includes(w), `安卓设置模板残留桌面文案/控件：${w}`);
});
