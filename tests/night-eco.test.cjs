// 1.3.2 修复：夜间节能档状态机（nightEco）+ 设置面板下拉/实际帧率/dpr/录屏统一走 effectiveQuality 口径。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');

function loadHelpers() {
  const m = app.match(/\/\/ ===== 安卓时间卡布局：纯函数区[\s\S]*?\/\/ ===== 纯函数区结束 =====/);
  assert.ok(m, '找不到纯函数区标记');
  return vm.runInNewContext('(function(){' + m[0] + '\nreturn {effectiveQualityOf,nextNightEco};})()', {});
}

test('effectiveQualityOf：白天按 settings.quality；夜间默认 eco；夜间手动覆盖 high 退出节能', () => {
  const h = loadHelpers();
  assert.equal(h.effectiveQualityOf(false, true, 'high'), 'high', '白天默认 60 帧');
  assert.equal(h.effectiveQualityOf(false, true, 'eco'), 'eco', '白天选节能保持节能');
  assert.equal(h.effectiveQualityOf(false, false, 'high'), 'high', '白天覆盖标记不影响');
  assert.equal(h.effectiveQualityOf(true, true, 'high'), 'eco', '入夜自动切节能');
  assert.equal(h.effectiveQualityOf(true, undefined, 'high'), 'eco', '旧存档缺省 nightEco 按 true');
  assert.equal(h.effectiveQualityOf(true, false, 'high'), 'high', '夜里显式选 60 帧退出节能');
  assert.equal(h.effectiveQualityOf(true, false, 'eco'), 'eco');
  assert.equal(h.effectiveQualityOf(true, true, 'eco'), 'eco');
});

test('nextNightEco：入夜(day→night)置 true；夜里再点夜/天亮/白天不动', () => {
  const h = loadHelpers();
  assert.equal(h.nextNightEco(false, true, false), true, '白天→入夜：自动切回节能（覆盖前一次夜里手改 60 帧）');
  assert.equal(h.nextNightEco(false, true, true), true);
  assert.equal(h.nextNightEco(true, true, false), false, '已在夜里：不重置用户的 60 帧选择');
  assert.equal(h.nextNightEco(true, false, false), false, '天亮：保留状态，白天回到 settings.quality');
  assert.equal(h.nextNightEco(false, false, true), true);
});

test('状态机全流程：默认夜→节能；夜改 60→持久 high；天亮→high；再入夜→又回节能；夜里选节能→白天保持节能', () => {
  const h = loadHelpers();
  let night = false, nightEco = true, quality = 'high';
  const eff = () => h.effectiveQualityOf(night, nightEco, quality);
  const enter = (n) => { nightEco = h.nextNightEco(night, n, nightEco); night = n; };
  const pick = (v) => { quality = v; nightEco = night ? v !== 'high' : true; };
  assert.equal(eff(), 'high', '白天默认 60 帧');
  enter(true); assert.equal(eff(), 'eco', '入夜自动切节能');
  pick('high'); assert.equal(eff(), 'high', '夜里改成 60 帧立即退出节能');
  assert.equal(quality, 'high'); assert.equal(nightEco, false);
  enter(false); assert.equal(eff(), 'high', '天亮回到白天 settings.quality=high');
  enter(true); assert.equal(eff(), 'eco', '下一次入夜仍自动切回节能');
  pick('eco'); assert.equal(eff(), 'eco'); assert.equal(nightEco, true);
  enter(false); assert.equal(eff(), 'eco', '夜里显式选过节能 → 白天保持节能');
  enter(true); assert.equal(eff(), 'eco');
});

test('源码接线：入夜入口都走 nextNightEco，显示与行为统一走 effectiveQuality', () => {
  // 持久化字段与旧存档兼容
  assert.ok(/night:false,nightEco:true,/.test(app), 'defaults 应含 nightEco:true');
  assert.ok(app.includes("'night','nightEco'"), 'readSettings 应读取 nightEco 布尔值');
  assert.ok(!app.includes("settings.night?'eco':settings.quality"), '旧的夜间硬编码 eco 必须移除');
  assert.ok(app.includes('const effectiveQuality=()=>effectiveQualityOf(settings.night,settings.nightEco,settings.quality);'), 'effectiveQuality 应走 effectiveQualityOf');
  // 入夜入口：applyNow 自动跟随 / 天气面板 夜·月相·白天 / 宿主 pondControl.set
  assert.ok(app.includes('settings.nightEco=nextNightEco(wasNight,night,settings.nightEco);'), 'applyNow 入夜应切节能');
  assert.ok(app.includes("settings.night=b.dataset.daynight==='night';settings.nightEco=nextNightEco(was,settings.night,settings.nightEco);"), '手动点「夜」应切节能');
  assert.ok(app.includes("settings.moonPhase=b.dataset.moonphase;settings.night=true;settings.nightEco=nextNightEco(was,true,settings.nightEco);"), '选月相应切节能');
  assert.ok(app.includes("settings.dayPhase=b.dataset.dayphase;settings.night=false;settings.nightEco=nextNightEco(was,false,settings.nightEco);"), '白天入口应传 nextNightEco');
  assert.ok(app.includes('settings.nightEco=nextNightEco(nightWas,settings.night,settings.nightEco);'), 'pondControl.set 设 night 也应切节能');
  // 下拉选中态 / 提示小字 / 手动切换
  assert.ok(app.includes("画面品质<small>节能模式限制至 30 帧；入夜自动切到节能档，可手动改回 60 帧</small>"), '画面品质小字应更新');
  assert.ok(app.includes("<option value=\"high\" ${effectiveQuality()==='high'?'selected':''}>细腻 · 60 帧</option><option value=\"eco\" ${effectiveQuality()==='eco'?'selected':''}>节能 · 30 帧</option>"), '下拉选中态必须按 effectiveQuality 渲染');
  assert.ok(app.includes("const v=e.target.value;if(settings.night){settings.quality=v;settings.nightEco=v!=='high';}else{settings.quality=v;settings.nightEco=true;}resize();persist();"), '夜间改 60 帧应写 nightEco=false 并 resize/persist');
  // dpr / 帧率 / 录屏统一口径
  assert.ok(app.includes('const targetFps=()=>Math.min(hostFps,effectiveQuality()===\'eco\'?30:60);'));
  assert.ok(app.includes('dpr=effectiveQuality()===\'eco\'?1:'), 'dpr 走 effectiveQuality');
  assert.ok(app.includes('renderer.resize(width,height,dpr,effectiveQuality())'), 'renderer.resize 走 effectiveQuality');
  assert.ok(app.includes('const fps=loopFps(effectiveQuality());'), '录屏 loopFps 走 effectiveQuality');
  // 跨页同步：比较有效档与 nightEco 并刷新打开中的下拉
  assert.ok(app.includes('const quality=effectiveQuality(),auto=settings.autoWeather,night=settings.night,nightEco=settings.nightEco;'), 'applyExternalSave 应记录 nightEco 与有效档');
  assert.ok(app.includes('if(effectiveQuality()!==quality||settings.night!==night||settings.nightEco!==nightEco)resize();'), '跨页同步 nightEco/有效档变化也要 resize');
  assert.ok(app.includes("const qel=$('#quality');if(qel)qel.value=effectiveQuality();"), '跨页同步后应刷新打开中的画面品质下拉');
});
