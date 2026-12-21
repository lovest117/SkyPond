// Android 1.3.5 落花满载手感：活跃上限 16、连续点击仍每次生成 3–4 片、按最旧整组回收、满额后落水反馈与清理正常。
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
function makePond(seed = 11, androidBudget = true) {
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

test('Android 1.3.5 落花满载回收：活跃上限 16；连点超过上限仍每次生成 3–4 片，最旧整组先回收，活跃数从不超限', () => {
  const { scene } = makePond(7, true);
  const limits = [];
  let recycledClicks = 0, prevBatch = 0;
  const sc = scene.scale;
  for (let i = 0; i < 16; i++) {
    const x = 300 + (i * 73) % 1000, y = 260 + (i * 41) % 380;
    const before = new Map(scene.sprinkle.map(p => [p, p.batch]));
    const res = scene.sprinklePetals(x, y);
    assert.ok(res.count >= 3 && res.count <= 4, `第 ${i + 1} 次点击仍生成 3–4 片，实际 ${res.count}`);
    assert.equal(res.max, 16, '安卓活跃上限 16');
    assert.equal(res.total, scene.sprinkle.length);
    assert.ok(scene.sprinkle.length <= 16, `第 ${i + 1} 次点击后活跃花瓣不超过 16，实际 ${scene.sprinkle.length}`);
    assert.ok(res.batch > prevBatch, '每次点击都属于新批次');
    prevBatch = res.batch;
    const newBatch = scene.sprinkle.filter(p => p.batch === res.batch);
    assert.equal(newBatch.length, res.count, '本次点击的新花瓣全部在活跃队列中');
    assert.ok(newBatch.every(p => Math.abs(p.tx - x) <= 55 * Math.max(.8, sc) && Math.abs(p.ty - y) <= 38 * Math.max(.8, sc)), '新花瓣在本次点击点附近原位生成');
    if (res.evicted > 0) {
      recycledClicks++;
      const remaining = new Set(scene.sprinkle.map(p => p.batch));
      const removedBatches = [...new Set([...before.values()].filter(b => !remaining.has(b)))].sort((a, b) => a - b);
      assert.ok(removedBatches.length >= 1, '满额点击回收了旧批次');
      assert.deepEqual(removedBatches, Array.from(res.evictedBatches).sort((a, b) => a - b), 'evictedBatches 记录与实际移除一致');
      const oldestBefore = Math.min(...before.values());
      assert.ok(removedBatches.includes(oldestBefore), '最旧的一整组优先被回收');
      assert.ok(Math.max(...removedBatches) < Math.min(...remaining), '只会回收比保留批次更早的旧组');
      assert.equal(scene.sprinkle.filter(p => removedBatches.includes(p.batch)).length, 0, '被回收旧组不残留');
    }
    limits.push(scene.sprinkle.length);
  }
  assert.ok(recycledClicks >= 6, `连续 16 次点击应在满额后多次回收（实际 ${recycledClicks} 次）`);
  assert.ok(Math.max(...limits) <= 16 && Math.max(...limits) >= 13, '活跃数在上限内充分利用（13–16）');
});

test('Android 1.3.5 满载后新花瓣：落水小水纹/水光、附近鱼轻靠近均保留；生命结束后花瓣/水纹/记录清理干净', () => {
  const { scene, sim, R } = makePond(5, true);
  let curiousCalls = 0;
  const origCurious = sim.curious ? sim.curious.bind(sim) : null;
  sim.curious = (x, y, r) => { curiousCalls++; return origCurious ? origCurious(x, y, r) : null; };
  let lastRes = null;
  for (let i = 0; i < 8; i++) lastRes = scene.sprinklePetals(420 + i * 90, 300 + (i % 3) * 70);
  assert.ok(lastRes && lastRes.evicted > 0, '第 8 次点击已触发旧组回收');
  assert.ok(lastRes.count >= 3 && lastRes.count <= 4, '满载后本次点击仍生成新花瓣');
  const active = scene.sprinkle.length;
  assert.ok(active > 0 && active <= 16);
  const newest = scene.sprinkle.filter(p => p.batch === lastRes.batch);
  assert.equal(newest.length, lastRes.count, '新批次花瓣保留在活跃队列中');
  // 让鱼靠近最后一次点击位置，检查附近鱼轻反馈（curious）仍触发。
  sim.fish[0].x = lastRes.x / 1672; sim.fish[0].y = lastRes.y / 941; sim.fish[0].flee = 0; sim.fish[0].goalTime = 0;
  // 活跃花瓣快速完成下落与触水。
  for (const p of scene.sprinkle) { p.delay = 0; p.appear = .05; p.impactDur = .08; }
  const impactsBefore = scene.petalImpacts.length;
  tick(scene, .35);
  const impacts = scene.petalImpacts.length - impactsBefore;
  assert.equal(impacts, active, '当前活跃花瓣全部触水并记录');
  assert.equal(curiousCalls, active, '每片触水均触发附近鱼轻靠近（满额回收后不丢失）');
  assert.ok(sim.fish[0].goalTime > 0 && sim.fish[0].goal, '落点附近鱼有轻靠近目标');
  assert.ok(scene.petalRipples.length > 0 && scene.petalRipples.length <= 18, '新花瓣触水仍产生局部小水纹，且不超安卓上限 18');
  assert.ok(scene.petalRipples.every(r => r.squash < 1 && r.r1 <= 15 * scene.scale), '小水纹仍为椭圆且局部短时');
  assert.ok(scene.lastPetalImpact && scene.lastPetalImpact.ripples > 0, '记录落水时刻/位置/水纹数');
  assert.equal(R.drops.length, 0, '仍不走触点大涟漪');
  // 生命周期结束后：花瓣、水纹清空；落水记录保留有界，不无限增长。
  tick(scene, 8.5);
  assert.equal(scene.sprinkle.length, 0, '停留时长后全部淡出回收，不残留');
  assert.equal(scene.petalRipples.length, 0, '小水纹短时消散');
  assert.ok(scene.petalImpacts.length <= 48, '落水记录有界（最多 48 条）');
});

test('桌面端落花保持 24 上限与原满额行为（不照搬安卓回收逻辑）', () => {
  const { scene } = makePond(13, false);
  let maxSeen = 0;
  for (let i = 0; i < 8; i++) {
    const res = scene.sprinklePetals(300 + i * 50, 360, 6);
    maxSeen = Math.max(maxSeen, scene.sprinkle.length);
    assert.ok(res.count >= 0);
    assert.ok(scene.sprinkle.length <= 24);
  }
  assert.equal(scene.sprinkle.length, 24, '桌面端仍能填满 24 片');
  assert.equal(maxSeen, 24);
  const capped = scene.sprinklePetals(900, 500, 6);
  assert.equal(capped.count, 0, '桌面端满额仍直接封顶（不替换）');
  assert.equal(capped.capped, true);
  assert.equal(scene.sprinkle.length, 24);
});