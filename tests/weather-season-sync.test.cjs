const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');

const plain = o => JSON.parse(JSON.stringify(o));

function loadPure() {
  const m = app.match(/\/\/ ===== 安卓时间卡布局：纯函数区[\s\S]*?\/\/ ===== 纯函数区结束 =====/);
  assert.ok(m, '找不到纯函数区标记');
  return vm.runInNewContext('(function(){' + m[0] + '\nreturn {normalizeVersePos, weatherAmountRowsVisible};})()', {});
}

test('1.3.4 天象滑杆显隐纯函数：晴/云两行都隐藏，雨只雨量，雪只雪量；安卓始终两行都显示', () => {
  const h = loadPure();
  assert.deepEqual(plain(h.weatherAmountRowsVisible('sunny', false)), { rain: false, snow: false });
  assert.deepEqual(plain(h.weatherAmountRowsVisible('cloudy', false)), { rain: false, snow: false });
  assert.deepEqual(plain(h.weatherAmountRowsVisible('rain', false)), { rain: true, snow: false });
  assert.deepEqual(plain(h.weatherAmountRowsVisible('snow', false)), { rain: false, snow: true });
  assert.deepEqual(plain(h.weatherAmountRowsVisible('unknown', false)), { rain: false, snow: false });
  for (const w of ['sunny', 'cloudy', 'rain', 'snow']) {
    assert.deepEqual(plain(h.weatherAmountRowsVisible(w, true)), { rain: true, snow: true }, `安卓保持原样：${w}`);
  }
});

test('1.3.4 天象滑杆模板：桌面按天象条件输出，文案精简；安卓保留原长文案', () => {
  assert.ok(app.includes("const amountRows=weatherAmountRowsVisible(settings.weather,androidHost);"), 'renderWeather 应按当前天象与端类型计算显示行');
  assert.ok(app.includes('const rainRow=amountRows.rain?'), '雨量行应由 amountRows.rain 控制');
  assert.ok(app.includes('const snowRow=amountRows.snow?'), '雪量行应由 amountRows.snow 控制');
  assert.ok(app.includes('<h3>天象</h3><div class="weather-options">${weatherTabs}</div>${rainRow}${snowRow}'), '天象面板只插入条件生成的两行');
  assert.ok(app.includes('${androidHost?`${rainLabel()} · 下雨时生效`:rainLabel()}'), '桌面雨量说明只保留量级，安卓保留旧后缀');
  assert.ok(app.includes('${androidHost?`${snowLabel()} · 落雪时生效，荷叶上会渐渐积雪`:`${snowLabel()} · 荷叶渐积雪`}'), '桌面雪量说明精简为“量级 · 荷叶渐积雪”，安卓保留旧文案');
});

test('1.3.4 天象切换即时显隐且不丢雨量/雪量数值：点击只改 weather，滑杆值读写/持久化同步保持', () => {
  assert.ok(app.includes("document.querySelectorAll('[data-weather]').forEach(b=>b.addEventListener('click',()=>{followOff();settings.weather=b.dataset.weather;weatherRequest++;persist();applyWeather();pickVerse(false);renderWeather();}));"), '切换天象应持久化并立即整块重绘');
  assert.ok(app.includes("settings.rainAmount=Number(e.target.value);const note=$('#rain-note');if(note)note.textContent=androidHost?`${rainLabel()} · 下雨时生效`:rainLabel();applyWeather();scheduleSave();"), '雨量输入保留数值并同步/保存');
  assert.ok(app.includes("settings.snowAmount=Number(e.target.value);const note=$('#snow-note');if(note)note.textContent=androidHost?`${snowLabel()} · 落雪时生效，荷叶上会渐渐积雪`:`${snowLabel()} · 荷叶渐积雪`;applyWeather();scheduleSave();"), '雪量输入保留数值并同步/保存');
  assert.ok(app.includes('rainAmount:.5,snowAmount:.5'), '默认值含雨量/雪量');
  assert.ok(app.includes("for(const key of ['volume','waterVol','weatherVol','musicVol','noiseVol','rainAmount','snowAmount'])"), 'readSettings 保留雨量/雪量');
  assert.ok(app.includes('value="${settings.rainAmount}"') && app.includes('value="${settings.snowAmount}"'), '重绘时滑杆应回填已保存数值');
  assert.ok(app.includes("$('#rain-amount')?.addEventListener") && app.includes("$('#snow-amount')?.addEventListener"), '隐藏行不存在时不能报错');
  const clickHandler = "document.querySelectorAll('[data-weather]').forEach(b=>b.addEventListener('click',()=>{followOff();settings.weather=b.dataset.weather;weatherRequest++;persist();applyWeather();pickVerse(false);renderWeather();}));";
  assert.ok(!/rainAmount|snowAmount/.test(clickHandler), '切换天象不得重置雨量/雪量');
});

function loadApplyExternalSave(env) {
  const start = app.indexOf('function applyExternalSave(raw){');
  const end = app.indexOf('\nwindow.__pondSync=applyExternalSave;', start);
  assert.ok(start > 0 && end > start, '找不到 applyExternalSave');
  const fn = app.slice(start, end);
  const ctx = {
    console: { info() {}, warn() {}, log() {} },
    $: () => null,
    clamp: (v, a, b) => Math.min(b, Math.max(a, v)),
    QUEUE_CAP: 10,
    activePanel: null,
    width: 1, height: 1,
    scene: null,
    daily: { date: '2026-12-19', count: 0 },
    queue: [],
    rev: 1,
    editSig: '',
    androidHost: false,
    wallpaperMode: false,
    desktopSkill: 'feed', toggleSkill: 'feed',
    settings: { background: 'spring', weather: 'sunny', night: false, nightEco: false, autoWeather: false, silverCarp: false },
    simulation: { fish: [], allFish: [], residentsOn: false },
    sanitizeSave: d => d,
    normalizeInteract: v => v,
    syncInteractUI() {},
    effectiveQuality: () => 'high',
    editSignature: () => 'sig',
    marksHash: () => '',
    readSettings(src) { Object.assign(ctx.settings, src); },
    applyClockLayout() {},
    applyVersePos() {},
    applyBackground: (...a) => ctx._bgCalls.push(a),
    pickVerse: (...a) => ctx._pickCalls.push(a),
    uploadSprites() {},
    drainQueue() {},
    resize: (...a) => ctx._resizeCalls.push(a),
    applyWeather: (...a) => ctx._weatherCalls.push(a),
    fetchWeather: (...a) => ctx._fetchCalls.push(a),
    syncSound: (...a) => ctx._soundCalls.push(a),
    syncSoundUi() {},
    updateMeta() {},
    renderCollection() {},
    _bgCalls: [], _pickCalls: [], _resizeCalls: [], _weatherCalls: [], _fetchCalls: [], _soundCalls: [],
    ...env
  };
  vm.createContext(ctx);
  const applyExternalSave = vm.runInContext('(' + fn + ')', ctx);
  return { ctx, applyExternalSave };
}

function externalSave(settingsPatch, rev = 2) {
  return JSON.stringify({ rev, fish: [], queue: [], daily: { date: '2026-12-19', count: 0 }, settings: settingsPatch });
}

test('1.3.4 跨窗口四季同步（普通窗口）：外部存档 spring→summer/winter 触发 applyBackground(true) 并同步诗句/天气', () => {
  for (const [next, prev] of [['summer', 'spring'], ['winter', 'spring'], ['autumn', 'summer']]) {
    const { ctx, applyExternalSave } = loadApplyExternalSave({ wallpaperMode: false, settings: { background: prev, weather: 'sunny', night: false, nightEco: false, autoWeather: false, silverCarp: false } });
    applyExternalSave(externalSave({ background: next, weather: 'sunny', night: false, nightEco: false, autoWeather: false, silverCarp: false }));
    assert.deepEqual(ctx._bgCalls, [[true]], `${prev}→${next} 普通窗口保留淡入切换`);
    assert.deepEqual(ctx._pickCalls, [[false]], '季节变化应刷新诗句');
    assert.deepEqual(ctx._weatherCalls, [[]], '天气呈现同步刷新');
    assert.equal(ctx.settings.background, next);
    assert.equal(ctx._resizeCalls.length, 0, '仅换底图不应触发 resize');
  }
});

test('1.3.4 跨窗口四季同步（壁纸页）：外部存档换季走无延迟 applyBackground(false)，后台定时器受限也不丢更新', () => {
  const { ctx, applyExternalSave } = loadApplyExternalSave({ androidHost: false, wallpaperMode: true, settings: { background: 'spring', weather: 'sunny', night: false, nightEco: false, autoWeather: false, silverCarp: false } });
  applyExternalSave(externalSave({ background: 'winter', weather: 'snow', night: false, nightEco: false, autoWeather: false, silverCarp: false }));
  assert.deepEqual(ctx._bgCalls, [[false]], '壁纸页必须直切，不能依赖延时定时器');
  assert.deepEqual(ctx._pickCalls, [[false]], '壁纸页换季/天象也应刷新诗句');
  assert.equal(ctx.settings.background, 'winter');
  assert.equal(ctx.settings.weather, 'snow');
});

test('1.3.4 跨窗口同步不误触发、不写回、不碰安卓：底图未变不调用，同步路径不 persist，安卓不调用底图刷新', () => {
  const a = loadApplyExternalSave({ wallpaperMode: true, settings: { background: 'spring', weather: 'sunny', night: false, nightEco: false, autoWeather: false, silverCarp: false } });
  a.applyExternalSave(externalSave({ background: 'spring', weather: 'sunny', night: true, nightEco: true, autoWeather: false, silverCarp: false }));
  assert.equal(a.ctx._bgCalls.length, 0, '底图未变不应重刷');
  assert.deepEqual(a.ctx._resizeCalls, [[]], '昼夜变化走既有 resize 路径');

  const fnText = app.slice(app.indexOf('function applyExternalSave(raw){'), app.indexOf('\nwindow.__pondSync=applyExternalSave;'));
  assert.ok(!/\bpersist\s*\(/.test(fnText), 'applyExternalSave 不应写回存档，避免窗口互相覆盖');

  const d = loadApplyExternalSave({ androidHost: true, wallpaperMode: true, settings: { background: 'spring', weather: 'sunny', night: false, nightEco: false, autoWeather: false, silverCarp: false } });
  d.applyExternalSave(externalSave({ background: 'summer', weather: 'rain', night: false, nightEco: false, autoWeather: false, silverCarp: false }));
  assert.equal(d.ctx._bgCalls.length, 0, '安卓分支保持原样，不新增底图同步调用');
  assert.equal(d.ctx._pickCalls.length, 0, '安卓分支保持原样，不新增诗句刷新');
});

function loadApplyBackground() {
  const start = app.indexOf('function applyBackground(animate){');
  const end = app.indexOf('\n}', start) + 2;
  assert.ok(start > 0 && end > start, '找不到 applyBackground');
  const fn = app.slice(start, end);
  const bed = { style: {} };
  const timers = [];
  const ctx = {
    BACKGROUNDS: [
      { id: 'spring', src: 'assets/spring.webp' },
      { id: 'summer', src: 'assets/summer.webp' },
      { id: 'winter', src: 'assets/winter.webp' }
    ],
    settings: { background: 'summer' },
    bed,
    canvasEl: { style: {} },
    timers,
    timersUsed: 0,
    bedTextures: [],
    $: sel => (sel === '.pond-bed' ? bed : sel === '#world' ? ctx.canvasEl : null),
    renderer: { kind: 'webgl2', setBedImage(img) { ctx.bedTextures.push(img.src); } },
    Image: class FakeImage { set src(v) { this._src = v; if (this.onload) this.onload(); } get src() { return this._src; } },
    setTimeout(fn, ms) { ctx.timersUsed++; ctx.timers.push({ fn, ms }); return ctx.timersUsed; }
  };
  vm.createContext(ctx);
  const applyBackground = vm.runInContext('(' + fn + ')', ctx);
  return { ctx, applyBackground, bed, timers };
}

test('1.3.4 applyBackground 路径：直切同时更新 2D 背景与 WebGL 贴图；淡入仍走原定时切换', () => {
  const direct = loadApplyBackground();
  direct.applyBackground(false);
  assert.ok(direct.bed.style.backgroundImage.includes('assets/summer.webp'), '直切应立即更新 CSS 底图');
  assert.deepEqual(direct.ctx.bedTextures, ['assets/summer.webp'], '直切应立即走 setBedImage 更新 WebGL 贴图');
  assert.equal(direct.ctx.timersUsed, 0, '直切不应创建延时定时器');

  const fade = loadApplyBackground();
  fade.applyBackground(true);
  assert.ok(!fade.bed.style.backgroundImage, '淡入先压暗，不应立即换图');
  assert.equal(fade.bed.style.filter, 'brightness(.28)');
  assert.equal(fade.timers.length, 1);
  assert.equal(fade.timers[0].ms, 340);
  fade.timers.shift().fn();
  assert.ok(fade.bed.style.backgroundImage.includes('assets/summer.webp'), '340ms 后换图');
  assert.deepEqual(fade.ctx.bedTextures, ['assets/summer.webp'], '换图同时更新 WebGL 贴图');
  fade.timers.shift().fn();
  assert.equal(fade.bed.style.filter, '', '回升亮度');
  fade.timers.shift().fn();
  assert.equal(fade.bed.style.transition, '', '清理过渡');

  assert.ok(app.includes("applyBackground(true);pickVerse(false);persist();renderWeather();"), '单窗口点击四季仍保留原淡入切换');
});
