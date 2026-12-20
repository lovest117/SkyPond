const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../core.js');
const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const app = read('app.js'), css = read('style.css'), html = read('index.html'), sceneSrc = read('scene.js'), coreSrc = read('core.js');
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

function loadSkillFunctions() {
  const nextSrc = app.match(/function nextDesktopSkill\([\s\S]*?\n\}/)[0];
  const viewSrc = app.match(/function desktopSkillView\([\s\S]*?\n\}/)[0];
  return vm.runInNewContext(`(function(){${nextSrc}\n${viewSrc}\nreturn {nextDesktopSkill,desktopSkillView};})()`, {});
}
const skills = loadSkillFunctions();

test('1.3.7/1.3.8 互动 UI：单按钮投喂↔撩拨、独立落花、无独立捞月按钮；文案统一「撩拨」「落花」且无旧词', () => {
  // 单按钮骨架与独立落花；无水中捞月独立按钮
  assert.equal((html.match(/id="feed-button"/g) || []).length, 1);
  assert.ok(html.includes('id="feed-label"') && html.includes('id="feed-icon"') && html.includes('data-icon="feed"'));
  assert.ok(html.includes('id="petal-button"') && html.includes('aria-label="落花"') && html.includes('title="落花"'));
  assert.ok(!html.includes('撒花瓣') && !app.includes('撒花瓣'), '桌面端统一「落花」，不得残留「撒花瓣」');
  assert.ok(!html.includes('moon-button') && !html.includes('moonlake') && !html.includes('水中捞月'), '独立捞月按钮已移除，不占位');
  assert.ok(css.includes('body:not(.android) .dock-skill{min-width:74px;justify-content:center}'), '切换按钮宽度稳定');
  assert.ok(css.includes('body:not(.android) .dock-button.dock-action.active{background:#58715c;color:#fffef1;box-shadow:0 3px 8px #44584020}'), '落花选中态克制高亮');
  // 旧技能名在桌面 UI/逻辑/原生入口中清干净
  const natives = ['native/windows/PondApp.cs', 'native/windows/PondWindows.cs', 'native/windows/AppInfo.cs'].map(read).join('\n');
  for (const [name, text] of [['app.js', app], ['index.html', html], ['scene.js', sceneSrc], ['core.js', coreSrc], ['native', natives]]) {
    assert.ok(!text.includes('惊扰') && !text.includes('驱赶'), `${name} 不应残留「惊扰/驱赶」`);
  }
  // 提示句：保留原字句，绝无「惊扰模式 ·」前缀；落花新提示
  assert.ok(app.includes('轻点水面，惊起一池生灵') && !app.includes('惊扰模式'));
  assert.ok(app.includes('轻点水面，落下一捧花瓣') && !app.includes('撒下一捧花瓣'));
  // 两圈同心涟漪图标：仅两个圆（两个 M12 路径起点），不用 emoji/多圈
  const ripple = app.match(/ripple:'([^']+)'/)[1];
  assert.equal((ripple.match(/M12 /g) || []).length, 2, '撩拨图标为两个同心圆');
  assert.ok(!/\p{Extended_Pictographic}/u.test(ripple), '不使用 emoji');
  const feedIcon = app.match(/feed:'([^']+)'/)[1];
  assert.ok(feedIcon.length > 10 && feedIcon !== ripple, '投喂图标保留且与涟漪图标不同');
});

test('1.3.7 技能切换状态机：投喂↔撩拨单按钮全分支；落花独立选中/切回，高亮只标当前技能', () => {
  // 初始投喂；点切换 → 撩拨；再点 → 投喂
  let s = skills.nextDesktopSkill('feed', 'feed', 'toggle');
  assert.deepEqual({ ...s }, { skill: 'disturb', toggle: 'disturb' });
  s = skills.nextDesktopSkill(s.skill, s.toggle, 'toggle');
  assert.deepEqual({ ...s }, { skill: 'feed', toggle: 'feed' });
  // 投喂 → 落花（独立选中）→ 再点落花切回投喂
  s = skills.nextDesktopSkill('feed', 'feed', 'petal');
  assert.deepEqual({ ...s }, { skill: 'petal', toggle: 'feed' });
  s = skills.nextDesktopSkill(s.skill, s.toggle, 'petal');
  assert.deepEqual({ ...s }, { skill: 'feed', toggle: 'feed' });
  // 撩拨 → 落花 → 再点落花切回撩拨；或直接点切换按钮恢复撩拨
  s = skills.nextDesktopSkill('disturb', 'disturb', 'petal');
  assert.deepEqual({ ...s }, { skill: 'petal', toggle: 'disturb' });
  s = skills.nextDesktopSkill(s.skill, s.toggle, 'toggle');
  assert.deepEqual({ ...s }, { skill: 'disturb', toggle: 'disturb' });
  s = skills.nextDesktopSkill('disturb', 'disturb', 'petal');
  s = skills.nextDesktopSkill(s.skill, s.toggle, 'petal');
  assert.deepEqual({ ...s }, { skill: 'disturb', toggle: 'disturb' });
  // 投喂态落花 → 点切换先恢复投喂，再点切到撩拨
  s = skills.nextDesktopSkill('feed', 'feed', 'petal');
  s = skills.nextDesktopSkill(s.skill, s.toggle, 'toggle');
  assert.deepEqual({ ...s }, { skill: 'feed', toggle: 'feed' });
  s = skills.nextDesktopSkill(s.skill, s.toggle, 'toggle');
  assert.deepEqual({ ...s }, { skill: 'disturb', toggle: 'disturb' });
  // UI 视图全分支：文字/图标/aria/提示/高亮
  const vf = skills.desktopSkillView('feed', 'feed');
  assert.equal(vf.name, '投喂'); assert.equal(vf.iconId, 'feed'); assert.equal(vf.active, true); assert.equal(vf.petal, false);
  assert.equal(vf.hint, '轻点水面，投下一点欢喜'); assert.ok(vf.aria.includes('当前技能：投喂') && vf.aria.includes('点击切换为撩拨'));
  const vd = skills.desktopSkillView('disturb', 'disturb');
  assert.equal(vd.name, '撩拨'); assert.equal(vd.iconId, 'ripple'); assert.equal(vd.active, true); assert.equal(vd.petal, false);
  assert.equal(vd.hint, '轻点水面，惊起一池生灵'); assert.ok(!vd.hint.includes('惊扰') && !vd.hint.includes('模式'));
  assert.ok(vd.aria.includes('当前技能：撩拨') && vd.aria.includes('点击切换为投喂'));
  const vpf = skills.desktopSkillView('petal', 'feed');
  assert.equal(vpf.name, '投喂'); assert.equal(vpf.iconId, 'feed'); assert.equal(vpf.active, false, '落花选中时切换按钮不高亮'); assert.equal(vpf.petal, true);
  assert.equal(vpf.hint, '轻点水面，落下一捧花瓣'); assert.equal(vpf.aria, '当前技能：落花，点击切回投喂');
  assert.equal(vpf.petalAria, '落花，已选中，点击切回');
  const vpd = skills.desktopSkillView('petal', 'disturb');
  assert.equal(vpd.name, '撩拨'); assert.equal(vpd.iconId, 'ripple'); assert.equal(vpd.active, false); assert.equal(vpd.petal, true);
  assert.equal(vpd.aria, '当前技能：落花，点击切回撩拨');
  // 源码接线：两个按钮都走状态机，不允许出现旧式只换皮/只改 feedMode 的写法
  assert.ok(app.includes("nextDesktopSkill(desktopSkill,toggleSkill,'toggle')") && app.includes("nextDesktopSkill(desktopSkill,toggleSkill,'petal')"));
  assert.ok(!app.includes('feedMode=!feedMode'));
});

test('1.3.7 点击池塘实际分支：feed / disturb / petal 与 window.pondTap 均调用当前技能，不再残留投喂', () => {
  const calls = [];
  const sandbox = {
    androidHost: false, clockAdjusting: false, desktopSkill: 'feed', feedMode: true, sound: { active: false, tap() { calls.push(['tap']); }, plop() {} },
    scene: {
      scale: 1, startle: (x, y) => calls.push(['startle', x, y]), drop: () => {},
      sprinklePetals: (x, y) => { calls.push(['petal', x, y]); return { count: 4, x, y }; },
      disturbAt: (x, y) => { calls.push(['disturb', x, y]); return { hits: ['water'], fallback: true }; }
    },
    simulation: { food: [], feed(x, y) { calls.push(['feed', x, y]); this.food.push({ x, y }); return true; } },
    daily: { date: 'd', count: 0 }, dayKey: () => 'd', updateMeta() {}, scheduleSave() {}, toast: () => calls.push(['toast']),
    window: {}, initAudio() {}, queue: [], settings: {}, persist() {}
  };
  const vmCtx = vm.createContext(sandbox);
  const petalSrc = app.match(/function petalAt\(x,y\)\{[^\n]*\}/)[0];
  const feedSrc = app.slice(app.indexOf('function feedAt(x,y)'), app.indexOf('// 1.3.6 位置感应撩拨'));
  const disturbSrc = app.match(/function disturbAt\(x,y\)\{[^\n]*\}/)[0];
  vm.runInContext(`${petalSrc}\n${disturbSrc}\n${feedSrc}`, vmCtx);
  // feed 模式
  vm.runInContext("desktopSkill='feed'; feedAt(100,200)", vmCtx);
  assert.deepEqual(calls.shift(), ['startle', 100, 200]);
  assert.deepEqual(calls.shift(), ['feed', 100, 200]);
  assert.equal(sandbox.simulation.food.length, 1, '投喂模式产生鱼食');
  // 投喂→撩拨：再点同一坐标只撩拨，不再投喂
  vm.runInContext("desktopSkill='disturb'; feedAt(100,200)", vmCtx);
  assert.deepEqual(calls.shift(), ['disturb', 100, 200]);
  assert.deepEqual(calls.shift(), ['tap']);
  assert.equal(sandbox.simulation.food.length, 1, '撩拨模式不增加鱼食');
  // 撩拨→撒花瓣：按点击坐标落点，不投喂也不撩拨
  vm.runInContext("desktopSkill='petal'; feedAt(640,360)", vmCtx);
  assert.deepEqual(calls.shift(), ['petal', 640, 360]);
  assert.deepEqual(calls.shift(), ['tap']);
  assert.equal(sandbox.simulation.food.length, 1);
  // 撒花瓣→投喂：恢复投喂
  vm.runInContext("desktopSkill='feed'; feedAt(320,480)", vmCtx);
  assert.deepEqual(calls.shift(), ['startle', 320, 480]);
  assert.deepEqual(calls.shift(), ['feed', 320, 480]);
  assert.equal(sandbox.simulation.food.length, 2);
  // 桌面壁纸 pondTap 入口同样按当前技能，而不是固定投喂
  const pondTapSrc = app.slice(app.indexOf('window.pondTap=(x,y)=>'), app.indexOf('// Wallpaper Engine web wallpaper lifecycle'));
  vm.runInContext(pondTapSrc, vmCtx);
  vm.runInContext("desktopSkill='disturb'; window.pondTap(700,500)", vmCtx);
  assert.deepEqual(calls.shift(), ['disturb', 700, 500]);
  assert.deepEqual(calls.shift(), ['tap']);
  assert.equal(sandbox.simulation.food.length, 2, '桌面壁纸点池塘在撩拨模式不投喂');
  vm.runInContext("desktopSkill='petal'; window.pondTap(820,540)", vmCtx);
  assert.deepEqual(calls.shift(), ['petal', 820, 540]);
  assert.deepEqual(calls.shift(), ['tap']);
  assert.equal(sandbox.simulation.food.length, 2);
  vm.runInContext("desktopSkill='feed'; window.pondTap(900,560)", vmCtx);
  assert.deepEqual(calls.shift(), ['startle', 900, 560]);
  assert.equal(sandbox.simulation.food.length, 3);
});

test('1.3.7 捞月并入撩拨：仅夜间有月时点月亮/倒影宽容范围触发；白天与星夜同点只走普通撩拨', () => {
  // 有月夜间：宽容命中（月心偏移也在范围内），落点用实际 moonAt
  let { scene } = makePond();
  scene.floaters = []; scene.turtles = []; scene.crabs = []; scene.butterflies = []; scene.dragonflies = []; scene.sim.fish.length = 0;
  scene.update(1 / 30, { ...BASE, night: true, moonPhase: 'full' });
  assert.equal(scene.moonOn, true);
  const [mx, my] = scene.moonAt, Rm = Math.max(40, 62 * scene.scale);
  const inHit = scene.disturbAt(mx + Rm * .86, my - Rm * .35);
  assert.deepEqual([...inHit.hits], ['moon']); assert.equal(inHit.moon, true); assert.equal(inHit.fallback, false);
  assert.ok(scene.moonScoop && scene.moonScoop.x === mx && scene.moonScoop.y === my, '在月亮实际渲染位置起涟漪');
  // 1.3.8：热区收紧到月亮与倒影近旁（不再用旧版 64–116px 宽范围），外缘不覆盖大片水面
  assert.ok(Rm <= Math.max(40, 62 * 1.12), '桌面月亮热区半径受控');
  ({ scene } = makePond());
  scene.floaters = []; scene.turtles = []; scene.crabs = []; scene.butterflies = []; scene.dragonflies = []; scene.sim.fish.length = 0;
  scene.update(1 / 30, { ...BASE, night: true, moonPhase: 'full' });
  const far = scene.disturbAt(mx + Rm * 1.6, my + Rm * .4);
  assert.ok(!far.hits.includes('moon')); assert.equal(scene.moonScoop, null, '离月亮较远不触发捞月');
  // 旧版宽容角落（约 100px）现在属于普通水面，避免误触
  const oldRm = Math.max(64, 104 * scene.scale);
  const oldCorner = scene.disturbAt(mx + oldRm * .86, my - oldRm * .35);
  assert.ok(!oldCorner.hits.includes('moon') && scene.moonScoop === null, '旧宽容角落不再误触发捞月');
  // 同一点白天：绝不触发
  ({ scene } = makePond());
  scene.floaters = []; scene.turtles = []; scene.crabs = []; scene.butterflies = []; scene.dragonflies = []; scene.sim.fish.length = 0;
  scene.update(1 / 30, { ...BASE, night: false, moonPhase: 'full' });
  const day = scene.disturbAt(mx, my);
  assert.ok(!day.hits.includes('moon') && scene.moonScoop === null);
  assert.equal(scene.scoopMoon(), null);
  // 同一点星夜/无月：场景不渲染月亮，绝不触发
  ({ scene } = makePond());
  scene.floaters = []; scene.turtles = []; scene.crabs = []; scene.butterflies = []; scene.dragonflies = []; scene.sim.fish.length = 0;
  scene.update(1 / 30, { ...BASE, night: true, moonPhase: 'none' });
  assert.equal(scene.moonOn, false);
  const star = scene.disturbAt(mx, my);
  assert.ok(!star.hits.includes('moon') && scene.moonScoop === null);
  assert.ok([...star.hits].includes('water') && star.fallback === true, '星夜点月位仍走普通撩拨涟漪兜底');
  // 切换状态干净重置：有月捞月中途 → 切星夜 / 天气 / 四时 / 底图
  for (const change of [{ moonPhase: 'none' }, { weather: 'cloudy' }, { dayPhase: 'dusk' }, { background: 'other' }]) {
    const p = makePond();
    p.scene.update(1 / 30, { ...BASE, night: true, moonPhase: 'full' });
    p.scene.disturbAt(p.scene.moonAt[0], p.scene.moonAt[1]);
    p.scene.sprinklePetals(400, 350, 4);
    assert.ok(p.scene.moonScoop && p.scene.sprinkle.length > 0);
    p.scene.update(1 / 30, { ...BASE, night: true, moonPhase: 'full', ...change });
    assert.equal(p.scene.moonScoop, null, `切 ${Object.keys(change)[0]} 后捞月状态清空`);
    assert.equal(p.scene.sprinkle.length, 0, `切 ${Object.keys(change)[0]} 后一次性花瓣状态清空`);
  }
});

test('1.3.8 落花按点击坐标俯视原位呈现：不同位置分别生成、不横跨屏幕飞行、鱼轻靠近、总数上限并可回收', () => {
  const { scene, R, sim } = makePond();
  scene.floaters = []; scene.turtles = []; scene.crabs = []; scene.butterflies = []; scene.dragonflies = [];
  const sc = scene.scale;
  const r1 = scene.sprinklePetals(420, 360);
  assert.equal(r1.clicked, true); assert.equal(r1.x, 420); assert.equal(r1.y, 360);
  const n1 = scene.sprinkle.length;
  assert.ok(n1 >= 3 && n1 <= 6);
  for (const p of scene.sprinkle) {
    assert.equal(p.state, 'appear');
    assert.ok(Math.abs(p.tx - 420) <= 55 * Math.max(.8, sc), '落点 x 在点击点附近');
    assert.ok(Math.abs(p.ty - 360) <= 38 * Math.max(.8, sc), '落点 y 在点击点附近');
    assert.ok(Math.abs(p.x - 420) <= 62 * Math.max(.8, sc) && Math.abs(p.y - 360) <= 46 * Math.max(.8, sc), '初始位置即点击点附近，不从顶部进入');
    assert.ok(p.y > 0, '绝不从 y<0 顶部落下');
    assert.ok(p.life >= 6 && p.life <= 10, '6–10 秒生命周期');
  }
  // 第二处点击：新花瓣在第二点附近原位生成，旧花瓣仍在第一处，不横跨屏幕飞行
  const r2 = scene.sprinklePetals(1040, 520);
  assert.equal(r2.x, 1040); assert.equal(r2.y, 520);
  const group2 = scene.sprinkle.slice(n1);
  assert.ok(group2.length >= 3 && group2.length <= 6);
  assert.ok(group2.every(p => Math.abs(p.tx - 1040) <= 55 * Math.max(.8, sc) && Math.abs(p.ty - 520) <= 38 * Math.max(.8, sc)));
  assert.ok(group2.every(p => Math.abs(p.x - 1040) <= 62 * Math.max(.8, sc) && Math.abs(p.y - 520) <= 46 * Math.max(.8, sc)), '第二组初始位置就在第二点击点附近');
  assert.ok(scene.sprinkle.slice(0, n1).every(p => Math.abs(p.tx - 420) <= 55 * Math.max(.8, sc)), '先前花瓣姿态不变');
  // 呈现完成贴水：局部小涟漪 + 附近鱼轻靠近 + 原位轻漂
  for (const p of scene.sprinkle) { p.delay = 0; p.appear = .05; p.impactDur = .06; }
  sim.fish[0].x = 1045 / 1672; sim.fish[0].y = 520 / 941; sim.fish[0].flee = 0; sim.fish[0].goalTime = 0;
  const impactsBefore = scene.petalImpacts.length;
  for (let i = 0; i < 20; i++) scene.update(1 / 30, BASE);
  assert.ok(scene.sprinkle.some(p => p.state === 'water'));
  const landed2 = scene.sprinkle.slice(n1).filter(p => p.state === 'water');
  assert.ok(landed2.length === group2.length && landed2.every(p => Math.abs(p.x - 1040) <= 70 * Math.max(.8, sc) && Math.abs(p.y - 520) <= 55 * Math.max(.8, sc)), '花瓣触水回弹后仍在第二点击点附近轻漂');
  assert.ok(scene.petalImpacts.length - impactsBefore >= group2.length, '第二组每片落水均有落点记录');
  assert.ok(scene.petalRipples.length > 0, '触水产生局部椭圆小水纹');
  assert.ok(sim.fish[0].goalTime > 0, '落点附近鱼轻靠近');
  // 上限与回收
  for (let i = 0; i < 12; i++) scene.sprinklePetals(200 + i * 100, 300 + (i % 3) * 80, 6);
  assert.ok(scene.sprinkle.length <= 24, '连续点击上限 24 片');
  step(scene, 16);
  assert.equal(scene.sprinkle.length, 0, '时长后全部淡出可回收');
});