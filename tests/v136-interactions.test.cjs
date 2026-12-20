const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../core.js');
const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const app = read('app.js'), css = read('style.css'), html = read('index.html');
const context = { window: { PondCore: core }, ImageData: class { constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); } } };
vm.runInNewContext(read('art.js'), context);
vm.runInNewContext(read('scene.js'), context);
const { PondScene } = context.window.PondScene;

function makePond(seed = 7) {
  let s = seed; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const R = { drops: [], imageToScreen: (x, y) => [x, y], drop(...a) { this.drops.push(a); } };
  const fish = [core.createFish(0, rnd), core.createFish(1, rnd)];
  const sim = new core.PondSimulation(fish, 1672, 941, rnd, [], false);
  const scene = new PondScene(R, sim, rnd); scene.layout(1672, 941);
  return { scene, R, sim, rnd };
}
const BASE = { weather: 'sunny', night: false, moonPhase: 'full', rainAmount: 0, snowAmount: 0, turtles: false, crabs: false, butterflies: false, silverCarp: false, dayPhase: 'noon' };
const step = (scene, seconds, over = {}) => { const n = Math.ceil(seconds * 30); for (let i = 0; i < n; i++) scene.update(1 / 30, { ...BASE, ...over }); };

test('1.3.6 桌面设置/引导句/全屏入口/标题版本源码守卫，安卓保持不动', () => {
  const dStart = app.indexOf('function desktopSettingsHtml(){');
  const rStart = app.indexOf('function renderSettings(){');
  const desktop = app.slice(dStart, rStart);
  const android = app.slice(rStart, app.indexOf(':desktopSettingsHtml();', rStart));
  assert.ok(desktop.includes('<p class="description settings-lead">将这半亩方塘，变成你独有的天光云影。</p>'));
  assert.ok(!desktop.includes('id="fullscreen"') && !desktop.includes('全屏观鱼'));
  assert.ok(desktop.includes('form-actions form-actions-note') && desktop.includes('自动保存在本机'));
  assert.ok(!android.includes('id="fullscreen"') && !android.includes('全屏观鱼'), '安卓设置页不再出现桌面全屏观鱼入口');
  assert.ok(css.includes('body:not(.android) .settings-lead{font-size:12px') && css.includes('body:not(.android) .form-actions.form-actions-note{justify-content:flex-start'));
  // Dock 沉浸入口保留；H/Esc 快捷键仅桌面/网页生效，安卓在 keydown 处理器开头早退
  assert.ok(html.includes('id="zen-button"') && html.includes('data-icon="expand"'));
  assert.ok(app.includes("document.addEventListener('keydown',e=>{if(androidHost)return;"), '安卓不注册 H/Esc 键盘快捷键');
  assert.ok(app.includes("e.key==='Escape'") && app.includes('exit-zen'), '桌面 Esc 退出沉浸保留');
  // 标题栏/托盘动态版本
  const info = read('native/windows/AppInfo.cs');
  assert.ok(info.includes('FileVersionInfo.GetVersionInfo(Application.ExecutablePath).FileVersion'));
  assert.ok(info.includes('"半亩方塘 v" + version'));
  const win = read('native/windows/PondWindows.cs'), pondApp = read('native/windows/PondApp.cs');
  assert.ok(win.includes('Text = AppInfo.Title + " Wallpaper"') && win.includes('Text = AppInfo.Title'));
  assert.ok(pondApp.includes('tray.Text = AppInfo.Title') && pondApp.includes('new ToolStripMenuItem(AppInfo.Title)'));
  assert.ok(html.includes('<title>半亩方塘 · 一方池塘，片刻闲心</title>'), '网页标签保持原诗意标题');
});

test('1.3.6/1.3.7/1.3.8 互动按钮与提示：单按钮投喂↔撩拨、独立落花、无独立捞月按钮，Android 隐藏；提示只在 Dock 上方且无旧前缀', () => {
  assert.ok(html.includes('id="feed-button"') && html.includes('id="feed-label"') && html.includes('id="feed-icon"'));
  assert.ok(html.includes('id="petal-button"') && html.includes('aria-label="落花"') && html.includes('title="落花"'));
  assert.ok(!html.includes('撒花瓣') && !app.includes('撒花瓣'), '桌面端不再出现「撒花瓣」旧称；统一为「落花」');
  assert.ok(!html.includes('id="moon-button"') && !html.includes('水中捞月') && !html.includes('moonlake'), '独立水中捞月按钮已移除');
  assert.ok(!html.includes('惊扰') && !html.includes('驱赶') && !app.includes('惊扰') && !app.includes('驱赶'), '桌面端不再出现旧技能名');
  assert.ok(css.includes('.android .dock-action{display:none!important}'), 'Android 不出现新增互动按钮');
  assert.ok(css.includes('body:not(.android) .dock-skill{min-width:74px;justify-content:center}'), '切换按钮宽度稳定');
  assert.ok(app.includes("skill==='disturb'?'轻点水面，惊起一池生灵'"), '撩拨提示不含旧前缀');
  assert.ok(app.includes("'轻点水面，落下一捧花瓣'") && !app.includes('撒下一捧花瓣'), '落花提示使用新文案');
  assert.ok(!app.includes('惊扰模式'), '提示不再有惊扰模式前缀');
  assert.ok(!app.includes('syncMoonButton') && !app.includes("$('#moon-button')"), '无独立捞月入口接线');
  assert.ok(app.includes('scene.sprinklePetals(x,y)') && app.includes('return petalAt(x,y)'), '落花按点击坐标接线');
  const feedClick = app.slice(app.indexOf("$('#feed-button').addEventListener('click'"), app.indexOf('// 1.3.8 落花'));
  assert.ok(feedClick.includes("nextDesktopSkill(desktopSkill,toggleSkill,'toggle')") && app.includes("const next=toggle==='feed'?'disturb':'feed';"), '桌面单按钮在投喂↔撩拨间切换');
  assert.ok(/androidHost\)\{setInteract[\s\S]*toast\(/.test(feedClick), 'Android 原有提示不变');
  const feedAt = app.slice(app.indexOf('function feedAt(x,y)'), app.indexOf('function syncInteractUI('));
  assert.ok(feedAt.includes("if(desktopSkill==='petal')return petalAt(x,y);") && feedAt.includes("if(desktopSkill==='disturb')return disturbAt(x,y);"), '桌面按当前技能分流');
  assert.ok(feedAt.includes("if(am==='disturb')return disturbAt(x,y);") && feedAt.includes("if(am==='petal')return petalAt(x,y);"), '安卓按三态分流撩拨/落花；投喂回落食路径');
});

test('1.3.6 时间卡 CSS：左栏固定居中、数字等宽、垂直墨迹校正，昼夜/窄屏规则', () => {
  const block = css.slice(css.indexOf('/* ===== 1.3.6'));
  assert.ok(block.includes('padding:20px 24px 19px 23px'));
  assert.ok(block.includes('grid-template-columns:94px auto;column-gap:24px;gap:0 24px'));
  assert.ok(block.includes('padding-left:24px'));
  assert.ok(block.includes('width:100%;justify-content:center;transform:translateY(-1.5px)'));
  assert.ok(block.includes('width:.588em;flex:0 0 .588em;text-align:center'));
  assert.ok(block.includes('grid-template-columns:78px auto;column-gap:16px') && block.includes('font-size:28px;transform:translateY(-1.2px)'));
  assert.ok(!block.includes('body.android'), '不触碰安卓时间卡样式');
  assert.ok(css.includes('body:not(.android).night.zen .weather-float #clock,') && css.includes('color:#f6ecd6'), '夜间时间沿用暖米白');
});

test('核心：scare 距离衰减/力度参数兼容；curious 只影响半径内鱼并设短目标', () => {
  const rnd = () => 0.5;
  const fish = [core.createFish(0, rnd), core.createFish(1, rnd), core.createFish(2, rnd)];
  const sim = new core.PondSimulation(fish, 1000, 600, () => 0.5, [], false);
  fish[0].x = .5; fish[0].y = .5; fish[1].x = .58; fish[1].y = .5; fish[2].x = .9; fish[2].y = .5;
  sim.scare(500, 300, 200, 1.2);
  assert.ok(fish[0].flee > fish[1].flee && fish[1].flee > 0, '越近惊得越急，半径内逐级衰减');
  assert.equal(fish[2].flee, 0, '半径外不惊动');
  // 默认力度兼容旧行为
  fish.forEach(f => { f.flee = 0; f.v = 0; });
  sim.scare(500, 300, 200);
  assert.ok(Math.abs(fish[1].flee - (.45 + (1 - 80 / 200) * .7)) < 1e-6);
  // curious：落点附近鱼转向前来，远处不动
  fish.forEach(f => { f.flee = 0; f.goalTime = 0; f.goal = null; });
  const n = sim.curious(500, 300, 130);
  assert.ok(n >= 1 && n <= 4);
  assert.ok(fish[0].goalTime > 0 && fish[0].goal, '附近鱼设置短时靠近目标');
  assert.equal(fish[2].goalTime, 0, '远处鱼不受影响');
});

test('位置撩拨：荷叶直接命中强、邻近按半径衰减轻晃，落水珠与水纹；空水面兜底有反馈', () => {
  const { scene, R } = makePond();
  const mk = (x, y, r = 60) => ({ f: [x, y, r, 'l', r * .7, 0], sx: x, sy: y, r, ja: 0, jv: 0, ox: 0, oy: 0, vx: 0, vy: 0 });
  const hit = mk(500, 400, 70), near = mk(580, 400, 50), far = mk(1000, 400, 50);
  scene.floaters = [hit, near, far];
  scene.turtles = []; scene.crabs = []; scene.butterflies = []; scene.dragonflies = []; scene.sim.fish.length = 0;
  const res = scene.disturbAt(505, 405);
  assert.ok(res.hits.includes('leaf'));
  step(scene, .16); // 1.3.8：荷叶/水珠延迟约 0.1s 传开
  assert.ok(Math.abs(hit.jv) > Math.abs(near.jv) && Math.abs(near.jv) > 0, '直接命中强于邻近，邻近仍有轻微反应');
  assert.equal(far.jv, 0, '范围外荷叶不动');
  assert.ok(Math.abs(hit.jv) <= 1.9 && Math.abs(near.jv) <= 1.9, '摆动有上限');
  assert.ok(scene.splashes.some(p => p.leaf), '叶面水珠/水花');
  assert.ok(R.drops.length >= 2, '触点与叶面涟漪');
  // 恢复：静置后叶片弹簧回稳
  step(scene, 5);
  assert.ok(Math.abs(hit.ja) < .03 && Math.abs(hit.ox) < 1, '荷叶晃动后自然回稳');
  // 空水面兜底
  const { scene: s2, R: r2 } = makePond();
  s2.floaters = []; s2.turtles = []; s2.crabs = []; s2.butterflies = []; s2.dragonflies = []; s2.sim.fish.length = 0;
  const before = r2.drops.length, empty = s2.disturbAt(420, 350);
  assert.deepEqual([...empty.hits], ['water']);
  assert.equal(empty.fallback, true);
  assert.ok(r2.drops.length > before, '空水面也有明显涟漪');
});

test('位置撩拨：鱼群命中半径与衰减；乌龟缩头下潜恢复；螃蟹躲藏恢复；蜻蜓蝴蝶飞离后回落', () => {
  const { scene, sim } = makePond();
  scene.floaters = []; scene.turtles = []; scene.crabs = []; scene.butterflies = []; scene.dragonflies = [];
  const f0 = sim.fish[0], f1 = sim.fish[1];
  f0.x = 600 / 1672; f0.y = 400 / 941; f0.flee = 0;
  f1.x = 760 / 1672; f1.y = 400 / 941; f1.flee = 0;
  const r = scene.disturbAt(600, 400);
  assert.ok(r.hits.includes('fish'));
  step(scene, .24); // 1.3.8：鱼群延迟约 0.2s 才惊散，不全体同时动
  assert.ok(f0.flee > f1.flee && f1.flee > 0, '近鱼比远鱼惊得急，远端衰减');
  // 乌龟
  const { scene: s2 } = makePond();
  s2.floaters = []; s2.crabs = []; s2.butterflies = []; s2.dragonflies = []; s2.sim.fish.length = 0;
  const t = s2.turtles[0]; t.x = 500 / 1672; t.y = 400 / 941; t.hide = 0; t.surfaced = 3; t.depthGoal = 0;
  const tr = s2.disturbAt(505, 405);
  assert.ok(tr.hits.includes('turtle'));
  step(s2, .32, { turtles: true }); // 1.3.8：乌龟/螃蟹层延迟约 0.3s
  assert.ok(t.hide > .5 && t.neck < 1 && t.depthGoal > .8 && t.surfaced === 0 && t.goalTime > 0, '缩头、下潜并加速游开');
  step(s2, 8, { turtles: true });
  assert.equal(t.hide, 0, '短暂受惊后恢复');
  // 螃蟹
  const { scene: s3 } = makePond();
  s3.floaters = []; s3.turtles = []; s3.butterflies = []; s3.dragonflies = []; s3.sim.fish.length = 0;
  const c = s3.crabs.find(x => x.state !== 'hidden') || s3.crabs[0];
  c.home = s3.crabHomes[0]; c.u = 0; c.v = 0; c.state = 'idle'; c.alpha = 1;
  const [cx, cy] = c.at(s3.R, c.home, 0, 0); c.x = cx; c.y = cy;
  const cr = s3.disturbAt(cx + 5, cy + 5);
  assert.ok(cr.hits.includes('crab'));
  step(s3, .32, { crabs: true }); // 螃蟹层延迟约 0.3s
  assert.ok(c.state === 'flee' || c.state === 'dive', '螃蟹受惊横移逃向缝隙');
  assert.ok(c.hideAfter >= 3.6 && c.hideAfter <= 6, '躲藏后稍后探头，不是十几秒长隐藏');
  // 蜻蜓/蝴蝶
  const { scene: s4 } = makePond();
  s4.floaters = []; s4.turtles = []; s4.crabs = []; s4.sim.fish.length = 0;
  const b = s4.butterflies[0], d = s4.dragonflies[0];
  b.x = 600; b.y = 300; b.state = 'rest'; b.alt = .2; b.timer = 8;
  d.x = 900; d.y = 300; d.state = 'hover'; d.alt = .2;
  const fly1 = s4.disturbAt(605, 305);
  assert.ok(fly1.hits.includes('fly'));
  const fly2 = s4.disturbAt(905, 305);
  assert.ok(fly2.hits.includes('fly'));
  step(s4, .4, { butterflies: true }); // 1.3.8：飞虫层最后（约 0.34–0.4s）惊起
  assert.ok(b.state === 'fly' && b.target && b.target.land === false, '蝴蝶惊起飞离');
  assert.ok(d.state === 'dart' && d.target, '蜻蜓振翅绕开');
  assert.ok(b.target.x !== undefined && !Number.isNaN(d.target.x));
});

test('位置撩拨：重复快速点击不叠加失控，涟漪队列与摆动有上限，日志有界', () => {
  const { scene } = makePond();
  const hit = { f: [500, 400, 70, 'l', 50, 0], sx: 500, sy: 400, r: 70, ja: 0, jv: 0, ox: 0, oy: 0, vx: 0, vy: 0 };
  scene.floaters = [hit]; scene.turtles = []; scene.crabs = []; scene.butterflies = []; scene.dragonflies = []; scene.sim.fish.length = 0;
  for (let i = 0; i < 40; i++) scene.disturbAt(505, 405);
  assert.ok(scene.pendingDrops.length <= 36, '延迟涟漪队列有上限');
  assert.ok(Math.abs(hit.jv) <= 1.9 && Math.abs(hit.vx) <= 42 && Math.abs(hit.vy) <= 34, '重复点击摆动被钳制');
  assert.ok(scene.disturbLog.length <= 12, '记录有界');
  assert.ok(scene.disturbLog.every(x => Number.isFinite(x.t) && Array.isArray(x.hits)));
  step(scene, 3);
  assert.ok(Number.isFinite(hit.ja) && Number.isFinite(hit.ox));
});

test('1.3.8 落花：点击坐标周边俯视原位呈现 3–6 片（不从顶部落下）、贴水轻漂、小涟漪与鱼轻靠近、时长后清空、上限 24 片', () => {
  const { scene, R, sim } = makePond();
  scene.floaters = []; scene.turtles = []; scene.crabs = []; scene.butterflies = []; scene.dragonflies = [];
  const res = scene.sprinklePetals(600, 400);
  assert.ok(res.count >= 3 && res.count <= 6 && scene.sprinkle.length === res.count, '约 3–6 片');
  assert.equal(res.clicked, true); assert.equal(res.x, 600); assert.equal(res.y, 400);
  assert.ok(scene.sprinkle.every(p => p.state === 'appear' && Math.abs(p.x - 600) <= 62 && Math.abs(p.y - 400) <= 46), '原位呈现：初始位置就在点击点附近，绝不从 y<0 顶部落下');
  assert.ok(scene.sprinkle.every(p => p.y > 0 && Math.abs(p.ty - 400) <= 45), '落点都在点击位置附近');
  assert.ok(scene.sprinkle.some(p => p.tone === 0) || scene.sprinkle.every(p => p.tone === 0 || p.tone === 1));
  // 让花瓣落点附近有鱼，呈现完成贴水后触发好奇靠近
  const p0 = scene.sprinkle[0]; p0.tx = 600; p0.ty = 400; p0.delay = 0;
  for (const p of scene.sprinkle) { p.delay = 0; p.appear = .08; p.impactDur = .06; }
  sim.fish[0].x = 610 / 1672; sim.fish[0].y = 400 / 941; sim.fish[0].flee = 0; sim.fish[0].goalTime = 0;
  const ripplesBefore = scene.petalRipples.length;
  for (let i = 0; i < 20; i++) scene.update(1 / 30, BASE);
  assert.ok(scene.sprinkle.some(p => p.state === 'water'), '触水回弹后已贴在水面');
  assert.ok(scene.sprinkle.every(p => ['water'].includes(p.state) || p.state === 'impact'), '全部完成下落并触水');
  assert.ok(scene.petalImpacts.length === res.count, '每片花瓣落水时刻/位置均有记录');
  assert.ok(scene.petalRipples.length > ripplesBefore, '每片触水在各自落点产生局部小水纹');
  assert.ok(scene.lastPetalImpact && Number.isFinite(scene.lastPetalImpact.t) && scene.lastPetalImpact.ripples > 0, '记录落水时刻与小水纹数量');
  assert.ok(sim.fish[0].goalTime > 0 && sim.fish[0].goal, '落点附近鱼轻微靠近/转头');
  // 到生命周期后全部融入水面并消失，不常驻
  step(scene, 13);
  assert.equal(scene.sprinkle.length, 0, '花瓣停片刻后淡出，不无限堆积');
  // 上限 24
  for (let i = 0; i < 10; i++) scene.sprinklePetals(null, null, 6);
  assert.ok(scene.sprinkle.length <= 24, '花瓣总数上限 24');
  const capped = scene.sprinklePetals(null, null, 6);
  assert.ok(scene.sprinkle.length <= 24 && (capped.count === 0 || capped.capped));
  step(scene, 15);
  assert.equal(scene.sprinkle.length, 0);
});

test('水中捞月：仅夜间有月可用；星夜/白天不可用；多圈涟漪约 5.6 秒复原，切状态立即清空，快点不叠加', () => {
  const { scene, R } = makePond();
  scene.floaters = []; scene.turtles = []; scene.crabs = []; scene.butterflies = []; scene.dragonflies = []; scene.sim.fish.length = 0;
  scene.update(1 / 30, { ...BASE, weather: 'sunny', night: false, moonPhase: 'full' });
  assert.equal(scene.scoopMoon(), null, '白天不可捞月');
  scene.update(1 / 30, { ...BASE, weather: 'sunny', night: true, moonPhase: 'none' });
  assert.equal(scene.moonOn, false, '星夜不渲染月亮');
  assert.equal(scene.scoopMoon(), null, '星夜/无月不可捞月');
  const starHit = scene.disturbAt(...scene.moonAt);
  assert.ok(!starHit.hits.includes('moon') && scene.moonScoop === null, '星夜点月影位置只走普通撩拨/涟漪兜底');
  scene.update(1 / 30, { ...BASE, weather: 'sunny', night: true, moonPhase: 'full' });
  assert.equal(scene.moonOn, true, '有月夜间 moonOn 为真');
  const drops0 = R.drops.length;
  const ms = scene.scoopMoon();
  assert.ok(ms && ms.life >= 5 && ms.life <= 6 && ms.rings.length === 7, '捞月起涟漪并计划复原时长');
  assert.ok(ms.x > 0 && ms.x < 1672 && ms.y > 0 && ms.y < 941);
  step(scene, .7, { night: true, moonPhase: 'full', weather: 'sunny' });
  assert.ok(scene.moonScoop && scene.moonScoop.age >= .6, '过程中月影仍被揉碎');
  assert.ok(R.drops.length >= drops0 + 3, '多圈涟漪逐步荡开');
  step(scene, 5.2, { night: true, moonPhase: 'full', weather: 'sunny' });
  assert.equal(scene.moonScoop, null, '约 5.6 秒后慢慢复原清空');
  // 快速重复点击只有一个状态对象，涟漪数有界
  const d1 = R.drops.length;
  for (let i = 0; i < 25; i++) scene.scoopMoon();
  assert.ok(scene.moonScoop && scene.moonScoop.rings.length === 7);
  assert.equal(R.drops.length - d1, 25, '每次点击只加一圈主涟漪，不叠加多套计划');
  // 切回无月/星夜立即清空；切回白天立即清空
  scene.update(1 / 30, { ...BASE, weather: 'sunny', night: true, moonPhase: 'none' });
  assert.equal(scene.moonScoop, null, '切星夜立刻还原');
  scene.update(1 / 30, { ...BASE, weather: 'sunny', night: true, moonPhase: 'full' });
  scene.scoopMoon();
  scene.update(1 / 30, { ...BASE, weather: 'sunny', night: false, moonPhase: 'full' });
  assert.equal(scene.moonScoop, null, '切回白天立刻还原');
});