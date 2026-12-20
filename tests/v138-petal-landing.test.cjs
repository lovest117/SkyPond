// 1.3.8 落花补足：俯视短距下落 → 触水瞬间小椭圆水纹/高光 + 轻微下沉回弹 → 全部贴水漂 → 自然淡出；记录落水时刻/位置/水纹数。
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../core.js');
const root = path.join(__dirname, '..');
const sceneSrc = fs.readFileSync(path.join(root, 'scene.js'), 'utf8');
const context = { window: { PondCore: core }, ImageData: class { constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); } } };
vm.runInNewContext(fs.readFileSync(path.join(root, 'art.js'), 'utf8'), context);
vm.runInNewContext(sceneSrc, context);
const { PondScene } = context.window.PondScene;

const BASE = { weather: 'sunny', night: false, moonPhase: 'full', rainAmount: 0, snowAmount: 0, turtles: false, crabs: false, butterflies: false, silverCarp: false, dayPhase: 'noon' };
function makePond(seed = 11) {
  let s = seed; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const R = { drops: [], imageToScreen: (x, y) => [x, y], drop(...a) { this.drops.push(a); } };
  const fish = [core.createFish(0, rnd), core.createFish(1, rnd)];
  const sim = new core.PondSimulation(fish, 1672, 941, rnd, [], false);
  const scene = new PondScene(R, sim, rnd); scene.layout(1672, 941);
  scene.floaters = []; scene.turtles = []; scene.crabs = []; scene.butterflies = []; scene.dragonflies = [];
  return { scene, R, sim, rnd };
}
const tick = (scene, seconds, over = {}) => { const n = Math.max(1, Math.ceil(seconds * 30)); for (let i = 0; i < n; i++) scene.update(1 / 30, { ...BASE, ...over }); };

test('1.3.8 落花四阶段：下落中 → 首片触水小水纹/高光 → 全部贴水漂 → 淡出回收，日志记录落水时刻/位置/水纹数量', () => {
  const { scene, sim, R } = makePond();
  let curiousCalls = 0; const oc = sim.curious ? sim.curious.bind(sim) : null;
  sim.curious = (x, y, r) => { curiousCalls++; return oc ? oc(x, y, r) : null; };
  const click = [800, 420];
  const res = scene.sprinklePetals(click[0], click[1], 5);
  assert.equal(res.count, 5);
  assert.equal(scene.petalRipples.length, 0);
  assert.equal(scene.petalImpacts.length, 0);
  scene.sprinkle.forEach((p, i) => { p.delay = 0; p.appear = .08 + i * .05; p.impactDur = .18; });

  // 阶段 1：下落中（全部仍 appear，尚无落水记录；首帧位置就在点击点近旁，无屏幕顶部落入）
  tick(scene, 1 / 30);
  assert.ok(scene.sprinkle.every(p => p.state === 'appear'));
  assert.ok(scene.sprinkle.every(p => Math.hypot(p.x - click[0], p.y - click[1]) <= 70));
  assert.ok(scene.sprinkle.every(p => p.fall > 0), '下落中保留俯视高度量供缩放/影子收拢');
  assert.equal(scene.petalImpacts.length, 0);
  assert.equal(curiousCalls, 0);

  // 阶段 2：首片触水——仅先到的花瓣进入 impact，出现各自落点局部小水纹，记录落水时刻/位置/水纹数
  tick(scene, .11);
  const impactsNow = scene.sprinkle.filter(p => p.state === 'impact');
  assert.ok(impactsNow.length >= 1 && impactsNow.length < 5, '首片先触水，其余仍在下落（错时，不整批同帧）');
  assert.ok(scene.sprinkle.some(p => p.state === 'appear'));
  assert.equal(scene.petalImpacts.length, impactsNow.length);
  assert.equal(curiousCalls, impactsNow.length, '仅触水花瓣触发附近鱼轻靠近');
  const rec = scene.lastPetalImpact;
  assert.ok(rec && Number.isFinite(rec.t) && Number.isFinite(rec.x) && Number.isFinite(rec.y) && rec.ripples >= 1 && rec.ripples <= 36);
  assert.ok(scene.petalRipples.length === impactsNow.length && scene.petalRipples.every(r => r.squash < 1 && r.r1 <= 15 * scene.scale), '每片各自一圈椭圆小水纹，局部短时');
  assert.ok(scene.petalRipples.every(r => Math.hypot(r.x - click[0], r.y - click[1]) <= 80), '水纹围绕各自落点，不是触点大涟漪');
  assert.equal(R.drops.length, 0, '不走触点大涟漪队列');

  // 阶段 3：全部回弹后稳定贴水漂（各有落水记录；小水纹短时消散）
  tick(scene, 1.1);
  assert.ok(scene.sprinkle.length === 5 && scene.sprinkle.every(p => p.state === 'water'), '全部贴水漂');
  assert.equal(scene.petalImpacts.length, 5, '每片落水时刻/位置均已记录');
  assert.equal(curiousCalls, 5);
  assert.ok(scene.sprinkle.every(p => Math.hypot(p.x - p.tx, p.y - p.ty) <= 12 * scene.scale), '贴水轻漂仍留在各自原位附近');
  tick(scene, .9);
  assert.equal(scene.petalRipples.length, 0, '小水纹短时消散，不常驻');

  // 阶段 4：生命周期末段渐暗/轻沉并淡出回收
  const life = Math.max(...scene.sprinkle.map(p => p.life));
  tick(scene, life + .6);
  assert.equal(scene.sprinkle.length, 0, '瓣停留一段时间后自然淡出回收');
  assert.equal(scene.petalRipples.length, 0);
});

test('1.3.8 落花触水层：下沉—回弹/颤动、贴水阴影与淡倒影、椭圆水纹与高光绘制在 surface，上限与清理完好', () => {
  const { scene, R } = makePond();
  scene.sprinklePetals(600, 380, 6);
  for (const p of scene.sprinkle) { p.delay = 0; p.appear = .01; p.impactDur = .3; }
  tick(scene, .08);
  assert.ok(scene.sprinkle.some(p => p.state === 'impact'));
  assert.ok(scene.petalRipples.length > 0);

  const drawStart = sceneSrc.indexOf('// 1.3.8 落花：');
  const drawEnd = sceneSrc.indexOf('for (const p of sim.food)', drawStart);
  const draw = sceneSrc.slice(drawStart, drawEnd);
  assert.ok(draw.includes("p.state === 'impact'") && draw.includes('const sink = down * .11 - up * .035') && draw.includes('wob = Math.sin'), '触水时有轻微下沉—回弹和颤动');
  assert.ok(draw.includes('贴水倒影') && draw.includes('p.y + (1.4 + 1.4 * Math.max(0, sink)) * scale'), '触水贴水时有淡倒影');
  assert.ok(draw.includes("R.sprite('shadow'") && draw.includes("R.sprite('surface', R.sprites.ring"), '水纹在 surface、阴影在 shadow');
  assert.ok(draw.includes('rad * r.squash') && draw.includes('rad * .2, rad * .1') && draw.includes('t < .55'), '水纹椭圆且触水初段有轻高光/水珠感');
  assert.ok(draw.includes('sunk = 1 - end') && draw.includes('p.y + 2.6 * scale * sunk'), '末段渐暗并略沉淡出');
  assert.ok(!draw.includes("R.sprite('air'") && !draw.includes('splashes.push'), '不做礼花扩散/不从屏幕顶部落下');
  assert.ok(sceneSrc.includes('this.sprinkleMax = 24') && sceneSrc.includes('this.petalRippleMax = 36'), '花瓣 24、水纹 36 有界');

  // 水纹上限：连续多批（清掉花瓣保留水纹）最多 36 圈，超限移出最早一圈
  let maxSeen = 0;
  for (let b = 0; b < 9; b++) {
    scene.sprinklePetals(300 + b * 40, 300, 6);
    for (const p of scene.sprinkle) { p.delay = 0; p.appear = .01; p.impactDur = 5; }
    tick(scene, .05);
    maxSeen = Math.max(maxSeen, scene.petalRipples.length);
    assert.ok(scene.petalRipples.length <= 36, '小水纹活动数不超过 36');
    scene.sprinkle.length = 0;
  }
  assert.ok(maxSeen === 36, '多批触水时水纹上限生效（36）');

  // 昼夜/四时/场景切换：花瓣、水纹、落水记录全部清空
  scene.sprinklePetals(500, 400, 4);
  for (const p of scene.sprinkle) { p.delay = 0; p.appear = .01; }
  tick(scene, .06);
  assert.ok(scene.sprinkle.length > 0 || scene.petalRipples.length > 0);
  scene.update(1 / 30, { ...BASE, night: true, moonPhase: 'full' });
  assert.equal(scene.sprinkle.length, 0);
  assert.equal(scene.petalRipples.length, 0);
  assert.equal(scene.petalImpacts.length, 0);
  assert.equal(scene.lastPetalImpact, null);
});