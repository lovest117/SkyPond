// 1.3.8：桌面跨窗口技能同步 + 壁纸页落花 + 俯视原位落花 + 文案/按钮同步。
// 不只做源码存在性检查：核心状态清洗、applyExternalSave 接收、feedAt/pondTap 壁纸分流、场景粒子生命周期均实际执行断言。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const core = require('../core.js');

const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const app = read('app.js'), sceneSrc = read('scene.js'), html = read('index.html'), css = read('style.css'), coreSrc = read('core.js');
const pondApp = read('native/windows/PondApp.cs');

const context = { window: { PondCore: core }, ImageData: class { constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); } } };
vm.runInNewContext(read('art.js'), context);
vm.runInNewContext(read('scene.js'), context);
const { PondScene } = context.window.PondScene;

function makePond(seed = 11) {
  let s = seed; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const R = { drops: [], imageToScreen: (x, y) => [x, y], drop(...a) { this.drops.push(a); } };
  const fish = [core.createFish(0, rnd), core.createFish(1, rnd)];
  const sim = new core.PondSimulation(fish, 1672, 941, rnd, [], false);
  const scene = new PondScene(R, sim, rnd); scene.layout(1672, 941);
  return { scene, R, sim, rnd };
}
const BASE = { weather: 'sunny', night: false, moonPhase: 'full', rainAmount: 0, snowAmount: 0, turtles: false, crabs: false, butterflies: false, silverCarp: false, dayPhase: 'noon' };
const step = (scene, seconds, over = {}) => { const n = Math.ceil(seconds * 30); for (let i = 0; i < n; i++) scene.update(1 / 30, { ...BASE, ...over }); };

function loadApplyExternalSave(env) {
  const start = app.indexOf('function applyExternalSave(raw){');
  const end = app.indexOf('\nwindow.__pondSync=applyExternalSave;', start);
  assert.ok(start > 0 && end > start, '找不到 applyExternalSave');
  const fn = app.slice(start, end);
  const syncCalls = [];
  const ctx = {
    console: { info() {}, warn() {}, log() {} },
    $: () => null,
    clamp: (v, a, b) => Math.min(b, Math.max(a, v)),
    QUEUE_CAP: 60,
    activePanel: null, width: 1, height: 1, scene: null,
    daily: { date: '2026-12-19', count: 0 }, queue: [], rev: 1, editSig: '',
    androidHost: false, wallpaperMode: true,
    desktopSkill: 'feed', toggleSkill: 'feed', feedMode: true,
    settings: { background: 'spring', weather: 'sunny', night: false, nightEco: false, autoWeather: false, silverCarp: false },
    simulation: { fish: [], allFish: [], residentsOn: false },
    sanitizeSave: core.sanitizeSave,
    normalizeInteract: core.normalizeInteract,
    syncInteractUI() { syncCalls.push([ctx.desktopSkill, ctx.toggleSkill]); },
    effectiveQuality: () => 'high',
    editSignature: () => 'sig',
    marksHash: () => '',
    readSettings(src) { Object.assign(ctx.settings, src); },
    applyClockLayout() {}, applyVersePos() {},
    applyBackground() {}, pickVerse() {}, uploadSprites() {}, drainQueue() {},
    resize() {}, applyWeather() {}, fetchWeather() {}, syncSound() {}, syncSoundUi() {}, updateMeta() {}, renderCollection() {},
    _syncCalls: syncCalls,
    ...env,
  };
  ctx.createPond = undefined;
  vm.createContext(ctx);
  const applyExternalSave = vm.runInContext('(' + fn + ')', ctx);
  return { ctx, applyExternalSave };
}

test('1.3.8 技能状态持久化清洗：desktopSkill/toggleSkill 缺省回落投喂，合法状态保留，非法值归一', () => {
  const fish = [{ id: 'koi-1', name: '小满', palette: 0, size: .9, seed: 1, eaten: 0, marks: [], adultSize: .9, fry: false, fedDates: [] }];
  for (const bad of [undefined, null, '', 'feedx', 'watch', 123, {}, []]) {
    const s = core.sanitizeSave({ fish, desktopSkill: bad, toggleSkill: bad });
    assert.equal(s.desktopSkill, 'feed', `旧/非法 desktopSkill 应回落 feed：${JSON.stringify(bad)}`);
    assert.equal(s.toggleSkill, 'feed');
  }
  for (const skill of ['feed', 'disturb']) {
    const s = core.sanitizeSave({ fish, desktopSkill: skill, toggleSkill: skill });
    assert.equal(s.desktopSkill, skill); assert.equal(s.toggleSkill, skill);
  }
  const petalDisturb = core.sanitizeSave({ fish, desktopSkill: 'petal', toggleSkill: 'disturb' });
  assert.equal(petalDisturb.desktopSkill, 'petal'); assert.equal(petalDisturb.toggleSkill, 'disturb', '落花保留取消后恢复的撩拨记录');
  const petalFeed = core.sanitizeSave({ fish, desktopSkill: 'petal', toggleSkill: 'feed' });
  assert.equal(petalFeed.desktopSkill, 'petal'); assert.equal(petalFeed.toggleSkill, 'feed');
  const inconsistent = core.sanitizeSave({ fish, desktopSkill: 'disturb', toggleSkill: 'feed' });
  assert.equal(inconsistent.desktopSkill, 'disturb'); assert.equal(inconsistent.toggleSkill, 'disturb', '非落花态下 toggle 必须与当前技能一致');
  assert.equal(core.normalizeDesktopSkill('bad', 'disturb').desktopSkill, 'disturb');
});

test('1.3.8 跨窗口同步行为：较新存档的 desktopSkill/toggleSkill 写入壁纸页并刷新 UI；旧 rev 不覆盖；存档随 persist/签名写入', () => {
  // 互动窗口切到落花（记录投喂），生成与 app.js persist 同构的存档 -> 壁纸页 applyExternalSave
  const raw = JSON.stringify({
    rev: 100, fish: [{ id: 'koi-1', name: '小满', palette: 0, size: .9, seed: 1, eaten: 0, marks: [], adultSize: .9, fry: false, fedDates: [] }], queue: [], daily: { date: '2026-12-19', count: 0 },
    settings: { background: 'spring', weather: 'sunny', night: false, nightEco: false, autoWeather: false, silverCarp: false },
    desktopSkill: 'petal', toggleSkill: 'feed'
  });
  const { ctx, applyExternalSave } = loadApplyExternalSave({ rev: 50, desktopSkill: 'feed', toggleSkill: 'feed' });
  applyExternalSave(raw);
  assert.equal(ctx.rev, 100, '采用较新 rev');
  assert.equal(ctx.desktopSkill, 'petal', '壁纸页技能同步为落花');
  assert.equal(ctx.toggleSkill, 'feed', '落花取消后恢复投喂的记录同步');
  assert.deepEqual(ctx._syncCalls, [['petal', 'feed']], '同步后必须刷新按钮/提示/aria UI');
  // 旧 rev 不能把落花翻回投喂（防止旧窗口迟到存档覆盖）
  applyExternalSave(JSON.stringify({ ...JSON.parse(raw), rev: 40, desktopSkill: 'feed', toggleSkill: 'feed' }));
  assert.equal(ctx.desktopSkill, 'petal', '旧 rev 不覆盖当前技能');
  assert.equal(ctx.toggleSkill, 'feed');
  // 再收到切回投喂 / 撩拨的新 rev，均应实时更新
  applyExternalSave(JSON.stringify({ ...JSON.parse(raw), rev: 101, desktopSkill: 'disturb', toggleSkill: 'disturb' }));
  assert.equal(ctx.desktopSkill, 'disturb'); assert.equal(ctx.toggleSkill, 'disturb');
  applyExternalSave(JSON.stringify({ ...JSON.parse(raw), rev: 102, desktopSkill: 'feed', toggleSkill: 'feed' }));
  assert.equal(ctx.desktopSkill, 'feed'); assert.equal(ctx.toggleSkill, 'feed');
  assert.equal(ctx._syncCalls.length, 3, '每次有效技能变化都刷新 UI（旧 rev 忽略）');
  // 源码接线：初始化从存档恢复、persist 写字段、交互窗口切换按钮立即 persist、原生宿主向其他 WebView 广播 __pondSync
  assert.ok(app.includes("desktopSkill=saved?.desktopSkill||'feed',toggleSkill=saved?.toggleSkill||'feed'"), '页面加载应按最新存档恢复技能');
  assert.ok(app.includes('...(androidHost?{interact}:{desktopSkill,toggleSkill})'), 'persist 应写入桌面技能状态');
  assert.ok(app.includes("androidHost?interact:[desktopSkill,toggleSkill]"), 'editSignature 应把技能变化计入 rev');
  const feedClick = app.slice(app.indexOf("$('#feed-button').addEventListener('click'"), app.indexOf('// 1.3.8 落花'));
  assert.ok(feedClick.includes('syncInteractUI();persist();'), '互动窗口切投喂↔撩拨后立即 persist 广播');
  const petalClick = app.slice(app.indexOf("$('#petal-button')?.addEventListener('click'"), app.indexOf('syncInteractUI();\n// 应用手动选择的池塘底图'));
  assert.ok(petalClick.includes('syncInteractUI();persist();'), '互动窗口切落花后立即 persist 广播');
  assert.ok(app.includes("addEventListener('storage',e=>{if(STORAGE_KEYS.includes(e.key)&&e.newValue)applyExternalSave(e.newValue);});"), '浏览器多标签 storage 事件链路');
  assert.ok(pondApp.includes('foreach (var v in Views) if (v != from) _ = v.CoreWebView2.ExecuteScriptAsync(call);'), 'Windows 原生宿主向所有其他 WebView2 实例广播存档');
  assert.ok(pondApp.includes('window.__pondSync&&__pondSync('), '广播调用 __pondSync');
});

test('1.3.8 壁纸窗口点击分流：wallpaperMode 下 pondTap 按同步后的 desktopSkill 在壁纸自身 scene 执行落花/撩拨/投喂', () => {
  const calls = [];
  const sandbox = {
    androidHost: false, wallpaperMode: true, clockAdjusting: false,
    desktopSkill: 'feed', toggleSkill: 'feed', feedMode: true,
    sound: { active: false, tap() { calls.push(['tap']); }, plop() {} },
    scene: {
      scale: 1, startle: (x, y) => calls.push(['startle', x, y]), drop: (x, y, r, s) => calls.push(['drop', x, y]),
      sprinklePetals: (x, y) => { calls.push(['sprinkle', x, y]); return { count: 4, x, y }; },
      disturbAt: (x, y) => { calls.push(['disturb', x, y]); return { hits: ['water'], fallback: true }; }
    },
    simulation: { food: [], feed(x, y) { calls.push(['feed', x, y]); this.food.push({ x, y }); return true; } },
    daily: { date: 'd', count: 0 }, dayKey: () => 'd', updateMeta() {}, scheduleSave() {}, toast: () => calls.push(['toast']),
    window: {}, initAudio() {}, queue: [], settings: {}, persist() {}
  };
  const ctx = vm.createContext(sandbox);
  const petalSrc = app.match(/function petalAt\(x,y\)\{[^\n]*\}/)[0];
  const feedSrc = app.slice(app.indexOf('function feedAt(x,y)'), app.indexOf('// 1.3.6 位置感应撩拨'));
  const disturbSrc = app.match(/function disturbAt\(x,y\)\{[^\n]*\}/)[0];
  const tapSrc = app.slice(app.indexOf('window.pondTap=(x,y)=>'), app.indexOf('// Wallpaper Engine web wallpaper lifecycle'));
  vm.runInContext(`${petalSrc}\n${disturbSrc}\n${feedSrc}\n${tapSrc}`, ctx);
  // 壁纸收到互动窗口同步的落花 -> pondTap 在壁纸自己的 scene 原位生成，不投喂不撩拨
  vm.runInContext("desktopSkill='petal'; toggleSkill='feed'; window.pondTap(812,436)", ctx);
  assert.deepEqual(calls.shift(), ['sprinkle', 812, 436], '壁纸点击走落花且用壁纸自己的 scene/坐标');
  assert.deepEqual(calls.shift(), ['tap']);
  assert.equal(sandbox.simulation.food.length, 0, '落花不得误投喂');
  assert.ok(!calls.some(c => c[0] === 'disturb'), '落花不得误撩拨');
  // 连续第二个坐标也在壁纸自身 scene 生效
  vm.runInContext("window.pondTap(1064,548)", ctx);
  assert.deepEqual(calls.shift(), ['sprinkle', 1064, 548]);
  assert.deepEqual(calls.shift(), ['tap']);
  // 切撩拨 -> 壁纸点击生态分支，不投喂
  vm.runInContext("desktopSkill='disturb'; toggleSkill='disturb'; window.pondTap(600,500)", ctx);
  assert.deepEqual(calls.shift(), ['disturb', 600, 500]);
  assert.deepEqual(calls.shift(), ['tap']);
  assert.equal(sandbox.simulation.food.length, 0);
  // 切回投喂 -> 壁纸落食
  vm.runInContext("desktopSkill='feed'; toggleSkill='feed'; window.pondTap(420,620)", ctx);
  assert.deepEqual(calls.shift(), ['startle', 420, 620]);
  while (calls.length && calls[0][0] === 'drop') calls.shift();
  assert.deepEqual(calls.shift(), ['feed', 420, 620]);
  assert.equal(sandbox.simulation.food.length, 1);
});

test('1.3.8 俯视原位落花行为：首帧粒子就在点击坐标附近、不从顶部落下；3–6 片、轻漂淡出、上限 24、两处点击互不横跨', () => {
  const { scene, R, sim } = makePond();
  scene.floaters = []; scene.turtles = []; scene.crabs = []; scene.butterflies = []; scene.dragonflies = [];
  const sc = scene.scale;
  const click = [840, 470];
  const res = scene.sprinklePetals(click[0], click[1]);
  assert.ok(res.count >= 3 && res.count <= 6);
  const first = scene.sprinkle.map(p => ({ x: p.x, y: p.y, tx: p.tx, ty: p.ty, state: p.state, life: p.life, delay: p.delay, appear: p.appear }));
  const maxR = Math.max(...first.map(p => Math.hypot(p.x - click[0], p.y - click[1])));
  assert.ok(maxR <= 62 * Math.max(.8, sc), `首帧所有粒子在点击点附近（实测最远 ${maxR.toFixed(1)}px）`);
  assert.ok(first.every(p => p.state === 'appear' && p.y > 0), '初始状态为原位呈现，无 y<0 顶部出生');
  assert.ok(first.every(p => p.life >= 6 && p.life <= 10), '生命周期 6–10 秒');
  // 点击第二处：两组各自留在自己的点击点附近，不横跨屏幕飞行
  const n1 = scene.sprinkle.length;
  scene.sprinklePetals(1360, 660);
  assert.ok(scene.sprinkle.length > n1 && scene.sprinkle.length <= 12);
  for (const p of scene.sprinkle.slice(0, n1)) assert.ok(Math.hypot(p.x - click[0], p.y - click[1]) < 80, '第一组留在第一点击点');
  for (const p of scene.sprinkle.slice(n1)) assert.ok(Math.hypot(p.x - 1360, p.y - 660) < 80, '第二组留在第二点击点');
  // 走完呈现阶段：贴水、产生局部小涟漪、鱼在附近轻靠近
  sim.fish[0].x = 842 / 1672; sim.fish[0].y = 470 / 941; sim.fish[0].flee = 0; sim.fish[0].goalTime = 0;
  const impactsBefore = scene.petalImpacts.length;
  step(scene, 1.2);
  assert.ok(scene.sprinkle.every(p => p.state === 'impact' || p.state === 'water'), '全部完成原位下落并触水（触水回弹或已贴水）');
  assert.ok(scene.petalImpacts.length >= impactsBefore + n1, '触水时记录每片落水时刻与位置');
  assert.ok(scene.petalRipples.length > 0, '触水起局部小水纹');
  step(scene, .9);
  assert.ok(scene.sprinkle.every(p => p.state === 'water'), '全部回弹后稳定贴水轻漂');
  assert.ok(sim.fish[0].goalTime > 0, '附近鱼轻靠近');
  for (const p of scene.sprinkle) {
    const cx = p.tx < 1000 ? click[0] : 1360, cy = p.tx < 1000 ? click[1] : 660;
    assert.ok(Math.hypot(p.x - cx, p.y - cy) <= 70 * Math.max(.8, sc), '轻漂仍留在原位附近');
  }
  // 生命周期结束自然淡出回收
  step(scene, 12);
  assert.equal(scene.sprinkle.length, 0);
  // 上限 24
  for (let i = 0; i < 10; i++) scene.sprinklePetals(200 + i * 100, 300 + (i % 3) * 80, 6);
  assert.ok(scene.sprinkle.length <= 24);
  // 源码层：落花不再走 air 层从顶部落下
  const drawSection = sceneSrc.slice(sceneSrc.indexOf('// 1.3.8 落花'), sceneSrc.indexOf('for (const p of sim.food)'));
  assert.ok(drawSection.includes("R.sprite('surface'") && !drawSection.includes("R.sprite('air'"), '落花只在 surface 层原位呈现');
  // 昼夜/四时切换立即清空一次性花瓣
  const p2 = makePond(); p2.scene.floaters = [];
  p2.scene.update(1 / 30, BASE); p2.scene.sprinklePetals(500, 400, 4);
  assert.ok(p2.scene.sprinkle.length > 0);
  p2.scene.update(1 / 30, { ...BASE, night: true, moonPhase: 'full' });
  assert.equal(p2.scene.sprinkle.length, 0, '切昼夜清空落花瞬时状态');
});

test('1.3.8 文案与 UI 统一「落花」：按钮/aria/title/提示两窗口同源；无旧词；Android 文件未改', () => {
  assert.ok(html.includes('id="petal-button"') && html.includes('aria-label="落花"') && html.includes('title="落花"'));
  assert.ok(html.includes('>落花</span>'));
  assert.ok(!html.includes('撒花瓣') && !html.includes('撒下') && !html.includes('惊扰') && !html.includes('驱赶'));
  for (const [name, text] of [['app.js', app], ['scene.js', sceneSrc], ['core.js', coreSrc], ['style.css', css]]) {
    assert.ok(!text.includes('撒花瓣') && !text.includes('惊扰') && !text.includes('驱赶'), `${name} 不残留旧称/旧文案`);
  }
  assert.ok(app.includes("'轻点水面，落下一捧花瓣'"));
  assert.ok(app.includes('当前技能：落花，点击切回${name}'));
  assert.ok(app.includes("'落花，已选中，点击切回'") && app.includes("'落花，点选后在池塘点击位置落花'"));
  // 两处窗口 DOM/UI 都由同一个 syncInteractUI/desktopSkillView 驱动
  assert.ok(app.includes('function syncInteractUI(){') && app.includes('const v=desktopSkillView(desktopSkill,toggleSkill);'));
  // 安卓源码未动（不含落花/技能同步实现）
  const main = read('android/java/com/skypond/koipond/MainActivity.java');
  assert.ok(!main.includes('desktopSkill') && !main.includes('落花') && !main.includes('toggleSkill'), 'Android 源码不接入桌面技能模型');
  assert.ok(app.includes("if(androidHost)feedMode=interact==='feed'"), 'Android feedMode 仍由 interact 驱动（三态：feed 才是投喂）');
});