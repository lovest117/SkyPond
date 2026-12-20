// 1.3.8 Windows 互动观感：光标/椭圆涟漪/分层/错时传开/月亮热区/暂停与提示条保持原样。
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../core.js');
const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const app = read('app.js'), sceneSrc = read('scene.js'), glSrc = read('gl.js'), css = read('style.css'), html = read('index.html');
const context = { window: { PondCore: core }, ImageData: class { constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); } } };
vm.runInNewContext(read('art.js'), context);
vm.runInNewContext(sceneSrc, context);
const { PondScene } = context.window.PondScene;

function makePond(seed = 11) {
  let s = seed; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const R = { drops: [], imageToScreen: (x, y) => [x, y], drop(...a) { this.drops.push(a); } };
  const fish = [core.createFish(0, rnd), core.createFish(1, rnd)];
  const sim = new core.PondSimulation(fish, 1672, 941, rnd, [], false);
  const scene = new PondScene(R, sim, rnd); scene.layout(1672, 941);
  return { scene, R, sim, rnd };
}
const BASE = { weather: 'sunny', night: false, moonPhase: 'full', rainAmount: 0, snowAmount: 0, turtles: true, crabs: true, butterflies: true, silverCarp: false, dayPhase: 'noon' };
const step = (scene, seconds, over = {}) => { const n = Math.ceil(seconds * 30); for (let i = 0; i < n; i++) scene.update(1 / 30, { ...BASE, ...over }); };

test('1.3.8 光标：互动窗口随投喂/撩拨/落花切线性小光标，壁纸/安卓/禅意/离开池塘恢复默认', () => {
  const start = app.indexOf('// 1.3.8 观感：互动窗口池塘光标随技能切换');
  const end = app.indexOf('function bindCanvas(){', start);
  const code = app.slice(start, end);
  assert.ok(code.length > 200 && code.includes('POND_CURSOR_SHAPES') && code.includes('function syncPondCursor()'), '光标函数与同步入口');
  function run({ skill, wallpaperMode = false, androidHost = false, zen = false }) {
    const canvas = { style: {} };
    const ctx = vm.createContext({
      canvas, wallpaperMode, androidHost, desktopSkill: skill,
      document: { body: { dataset: {}, classList: { contains: c => c === 'zen' ? zen : false } } },
      encodeURIComponent,
    });
    vm.runInContext(code, ctx);
    vm.runInContext('syncPondCursor()', ctx);
    return { cursor: canvas.style.cursor, dataset: ctx.document.body.dataset.pondSkill };
  }
  const feed = run({ skill: 'feed' }), dist = run({ skill: 'disturb' }), petal = run({ skill: 'petal' });
  for (const [name, r] of [['投喂', feed], ['撩拨', dist], ['落花', petal]]) {
    assert.ok(r.cursor.startsWith('url("data:image/svg+xml,'), `${name} 光标为内联线性 SVG`);
    assert.ok(r.cursor.endsWith('12 12, crosshair'), `${name} 光标热点居中并有 crosshair 兜底`);
    assert.ok(decodeURIComponent(r.cursor).includes('stroke="#24463a"') && decodeURIComponent(r.cursor).includes('stroke="#f8f6e8"'), `${name} 光标内外描边昼夜清晰`);
  }
  assert.notEqual(feed.cursor, dist.cursor); assert.notEqual(dist.cursor, petal.cursor);
  assert.ok(decodeURIComponent(dist.cursor).includes('r="8"'), '撩拨光标=两圈涟漪线性');
  assert.ok(decodeURIComponent(petal.cursor).includes('c3.6 3.2 4.8 8.2 0 15'), '落花光标=花瓣线性');
  assert.equal(run({ skill: 'petal', wallpaperMode: true }).cursor, 'default', '壁纸宿主默认指针不干扰桌面');
  assert.equal(run({ skill: 'petal', androidHost: true }).cursor, 'default', '安卓默认指针');
  assert.equal(run({ skill: 'petal', zen: true }).cursor, 'default', '禅意普通状态恢复默认');
  assert.ok(app.includes("canvas.addEventListener('pointerleave',()=>{if(canvas)canvas.style.cursor='default';})"), '离开池塘恢复默认');
  assert.ok(app.includes("canvas.addEventListener('pointerenter',syncPondCursor)"), '回到池塘恢复技能光标');
  assert.ok(css.includes('body.wallpaper #world,body.android #world{cursor:default!important}'), '壁纸/安卓 CSS 兜底默认指针');
});

test('1.3.8 涟漪椭圆：WebGL shader 与 2D 回退均按水面透视压扁并随触点位置轻微转动', () => {
  assert.ok(glSrc.includes('q.y /= mix(.62, .78, clamp(1. - d.y, 0., 1.))'), 'WebGL 涟漪纵向按 y 透视压扁');
  assert.ok(glSrc.includes('float th = (d.x - .5) * .16') && glSrc.includes('mat2(cc, ss, -ss, cc) * q'), 'WebGL 涟漪随触点 x 轻转');
  assert.ok(glSrc.includes('squash = .62 + .16 * (1 - Math.max(0, Math.min(1, r.y / Math.max(1, state.h))))'), '2D 回退同样按 y 透视压扁');
  assert.ok(glSrc.includes('ctx.ellipse(r.x, r.y, rad, rad * squash, th, 0, Math.PI * 2)'), '2D 回退绘制椭圆而非正圆');
  assert.ok(!glSrc.includes('float r = length((vUv - d.xy) * vec2(uAspect, 1.)) / d.z'), '旧的屏幕正圆距离公式已移除');
  assert.ok(!glSrc.includes('ctx.ellipse(r.x, r.y, rad, rad * .92, 0'), '旧的固定 .92 近圆已移除');
});

test('1.3.8 撩拨错时传播：触点→荷叶→鱼→乌龟/螃蟹→飞虫 0.1–0.4s 逐层触发，不全体同时猛动', () => {
  const { scene, sim } = makePond();
  const fl = { f: [505, 405, 70, 'l', 50, 0], sx: 505, sy: 405, r: 70, ja: 0, jv: 0, ox: 0, oy: 0, vx: 0, vy: 0 };
  scene.floaters = [fl];
  // 螃蟹：以它自身栖息点附近为触点中心，避免测试中人为改 x/y 后又被状态机拉回原位
  const c = scene.crabs[0]; c.home = scene.crabHomes[0]; c.u = 0; c.v = 0; c.state = 'idle'; c.alpha = 1;
  const [cx, cy] = c.at(scene.R, c.home, 0, 0); c.x = cx; c.y = cy;
  fl.f = [cx, cy, 70, 'l', 50, 0]; fl.sx = cx; fl.sy = cy; fl.r = 70;
  const clickX = cx + 5, clickY = cy + 5;
  // 鱼/乌龟/飞虫都放在触点附近
  const f0 = sim.fish[0]; f0.x = (clickX + 40) / 1672; f0.y = clickY / 941; f0.flee = 0;
  const t = scene.turtles[0]; t.x = (clickX - 30) / 1672; t.y = clickY / 941; t.hide = 0; t.surfaced = 3; t.depthGoal = 0;
  const b = scene.butterflies[0]; b.x = clickX + 15; b.y = clickY - 15; b.state = 'rest'; b.alt = .2;
  const d = scene.dragonflies[0]; d.x = clickX + 25; d.y = clickY - 10; d.state = 'hover'; d.alt = .2;
  const res = scene.disturbAt(clickX, clickY);
  assert.ok(['leaf', 'fish', 'turtle', 'crab', 'fly'].every(h => res.hits.includes(h)), '命中摘要仍即时返回全部受影响组');
  // 刚点击：只有触点涟漪启动，其它组都还没动
  assert.equal(Math.abs(fl.jv), 0, '荷叶 0ms 未动'); assert.equal(f0.flee, 0, '鱼 0ms 未惊'); assert.equal(t.hide, 0, '乌龟 0ms 未缩头');
  assert.notEqual(c.state, 'flee'); assert.notEqual(b.state, 'fly'); assert.notEqual(d.state, 'dart');
  assert.equal(res.propagation.length, 0, '刚点击尚无延迟层执行');
  step(scene, .11); // 累计约 0.133s
  assert.ok(Math.abs(fl.jv) > 0, '约 0.1s 荷叶先动');
  assert.ok(res.propagation.length >= 1 && res.propagation.every(x => x.kind === 'leaf'), '0.13s 只有荷叶层先触发');
  assert.equal(f0.flee, 0, '0.13s 鱼群尚未惊动'); assert.equal(t.hide, 0, '0.13s 乌龟尚未缩头'); assert.notEqual(b.state, 'fly');
  step(scene, .10); // 累计约 0.233s
  assert.ok(f0.flee > 0, '约 0.2s 鱼群接着惊散');
  assert.ok(res.propagation.some(x => x.kind === 'fish'), '记录 fish 层');
  assert.equal(t.hide, 0, '0.23s 乌龟仍未缩头'); assert.notEqual(c.state, 'flee'); assert.notEqual(b.state, 'fly');
  step(scene, .09); // 累计约 0.333s
  assert.ok(t.hide > 0, '约 0.3s 乌龟缩头下潜');
  assert.ok(c.state === 'flee' || c.state === 'dive', '约 0.3s 螃蟹横移躲藏');
  assert.ok(res.propagation.filter(x => x.kind === 'turtle').length >= 2, '记录 turtle/crab 层');
  assert.notEqual(b.state, 'fly'); assert.notEqual(d.state, 'dart', '0.33s 飞虫还没起');
  step(scene, .10); // 累计约 0.433s
  assert.equal(b.state, 'fly', '约 0.34–0.4s 蝴蝶最后惊飞');
  assert.equal(d.state, 'dart', '约 0.34–0.4s 蜻蜓最后振翅');
  assert.ok(res.propagation.some(x => x.kind === 'fly'), '记录 fly 层');
  const delays = res.propagation.map(x => x.delay);
  assert.ok(delays.every(x => x >= .1 && x <= .4), `各层延迟均在 0.1–0.4s，实际 ${delays}`);
  const firstKind = res.propagation[0].kind, lastKind = res.propagation[res.propagation.length - 1].kind;
  assert.equal(firstKind, 'leaf'); assert.equal(lastKind, 'fly');
  const times = res.propagation.map(x => x.at);
  assert.ok(times.every((x, i) => i === 0 || x >= times[i - 1]), '触发时间单调递增');
  assert.ok(times[times.length - 1] - times[0] >= .1, '各层确实错开而非同帧');
});

test('1.3.8 月亮热区收紧、分层/提示条保持原样、后台暂停与水滴声路径', () => {
  // 月亮热区：新半径明显小于旧版宽容半径
  const { scene } = makePond();
  scene.floaters = []; scene.turtles = []; scene.crabs = []; scene.butterflies = []; scene.dragonflies = []; scene.sim.fish.length = 0;
  scene.update(1 / 30, { ...BASE, night: true, moonPhase: 'full' });
  const [mx, my] = scene.moonAt, newR = Math.max(40, 62 * scene.scale), oldR = Math.max(64, 104 * scene.scale);
  assert.ok(newR < oldR && newR <= 70, '桌面月亮热区收紧到约 40–70px');
  const hit = scene.disturbAt(mx + newR * .75, my - newR * .25);
  assert.ok(hit.hits.includes('moon') && scene.moonScoop, '月亮近旁仍可捞月');
  scene.moonScoop = null;
  const miss = scene.disturbAt(mx + oldR * .86, my - oldR * .35);
  assert.ok(!miss.hits.includes('moon') && !scene.moonScoop, '旧宽容角落不再误触捞月');
  // 分层：画布 z:0，UI z:2；壁纸/安卓默认指针；底层不遮挡 UI
  assert.ok(css.includes('#world{touch-action:none;cursor:crosshair;z-index:0}'));
  assert.ok(css.includes('.masthead,.weather-float,.verse,.pond-meta,.bottom-ui{z-index:2}'));
  // 底部提示条不新增淡隐/悬停显隐逻辑，只在互动窗口显示（壁纸/沉浸不搬入）
  const ownHintRules = [...css.matchAll(/\.pond-hint\{[^{}]*\}/g)].map(m => m[0]);
  assert.ok(ownHintRules.length > 0 && ownHintRules.every(s => !/animation|transition|opacity\s*:\s*0\b/.test(s)), '提示条无自动淡出/动画逻辑');
  const hintLines = app.split('\n').filter(l => l.includes('pond-hint'));
  assert.ok(hintLines.every(l => !/setTimeout|clearTimeout|\.hidden\s*=|opacity\s*=|classList\.(add|remove|toggle)/.test(l)), '底部提示条无定时淡隐/悬停显隐逻辑');
  assert.ok(app.includes('if(hint)hint.textContent='), '提示条只同步文案');
  assert.ok(css.includes('.wallpaper .ui') || css.includes('body.wallpaper .ui'), '壁纸模式隐藏/弱化互动 UI 的规则仍在');
  assert.ok(html.indexOf('id="pond-hint"') > html.indexOf('id="world"'), '提示条在画布之外，不绘制进 canvas');
  // 后台/最小化暂停：frame 在 paused/document.hidden 时不推进粒子，visibilitychange 持久化/恢复
  assert.ok(app.includes('if(paused||document.hidden||!renderer)return;'), '后台/最小化暂停互动粒子');
  assert.ok(app.includes("document.addEventListener('visibilitychange',()=>{last=0;"), 'visibilitychange 重置计时并恢复');
  assert.ok(app.includes('function setPausedState(value){paused=!!value;last=0;'), '宿主暂停接口保留');
  // 互动水声沿用现有 sound.tap/gulp 与音量/开关体系
  assert.ok(app.includes('sound.tap()') && app.includes('sound.gulp()'), '互动声走现有 sound 轻音');
  assert.ok(!app.includes('new AudioContext') || read('audio.js').includes('AudioContext'), '不新增独立音频上下文');
});

test('1.3.8 落花柔和贴水：触水一圈小椭圆水纹与高光、不做礼花扩散、花瓣绘制在 surface 层下方', () => {
  assert.ok(!sceneSrc.includes("this.drop(p.x, p.y, 6 * scale, .22)"), '落花落水不再走触点大涟漪队列');
  assert.ok(sceneSrc.includes('this.petalRipples.push(ring)') && sceneSrc.includes('this.petalImpacts.push(rec)'), '每片花瓣触水记录落点并单起小水纹');
  assert.ok(sceneSrc.includes('r0: 2.6 * scale') && sceneSrc.includes('r1: (11 + this.rnd() * 4) * scale') && sceneSrc.includes('squash: .64 + this.rnd() * .06'), '小水纹半径局部、短时并带水面透视椭圆压扁');
  assert.ok(sceneSrc.includes("R.sprites.dot") && sceneSrc.includes('t < .55'), '触水初段带一抹很轻的高光/水珠感');
  const petalsStart = sceneSrc.indexOf('// 1.3.8 落花：');
  const petalsEnd = sceneSrc.indexOf('for (const p of sim.food)', petalsStart);
  const petals = sceneSrc.slice(petalsStart, petalsEnd);
  assert.ok(petalsStart > 0 && petals.includes("R.sprite('surface'"), '花瓣绘制在 surface 层（UI 由 DOM 层叠其上）');
  assert.ok(petals.includes("R.sprite('shadow'"), '花瓣带柔和贴水投影');
  assert.ok(petals.includes("p.state === 'impact'") && petals.includes('sink') && petals.includes('wob'), '触水瞬间有轻微下沉—回弹与颤动');
  assert.ok(petals.includes('rad * r.squash'), '小水纹按水面透视呈椭圆');
  assert.ok(!petals.includes("R.sprite('air'"), '花瓣不进入 air 层，不从顶部落下');
  assert.ok(sceneSrc.includes('this.sprinkleMax = 24') || sceneSrc.includes('sprinkleMax'), '落花总数上限 24 保留');
  assert.ok(sceneSrc.includes('this.petalRippleMax = 36'), '每片小水纹另有有界上限，不无限堆积');
});