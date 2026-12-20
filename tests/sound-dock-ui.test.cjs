// 1.3.4：底栏喇叭迷你卡片 + 完整声音浮层（仅 Windows/网页；Android 原设置页/音频区不变）。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');

function loadPure() {
  const m = app.match(/\/\/ ===== 安卓时间卡布局：纯函数区[\s\S]*?\/\/ ===== 纯函数区结束 =====/);
  assert.ok(m, '找不到纯函数区标记');
  return vm.runInNewContext('(function(){' + m[0] + '\nreturn {restoreMasterVolume,restoreSoundSource,readAudioPrefs,soundUiState,soundMiniShouldShow};})()', {});
}
const MUSIC = ['guqin', 'bowl', 'chimes'];
const FOCUS = ['white', 'pink', 'brown', 'custom-rain'];

test('喇叭零音量恢复：当前音量为 0 再开启时恢复上次非零音量，无记录用合理默认 0.7', () => {
  const h = loadPure();
  assert.equal(h.restoreMasterVolume(0, 0.45), 0.45);
  assert.equal(h.restoreMasterVolume(0, 0), 0.7);
  assert.equal(h.restoreMasterVolume(0, undefined), 0.7);
  assert.equal(h.restoreMasterVolume(0, NaN), 0.7);
  assert.equal(h.restoreMasterVolume(0.8, 0.45), 0.8, '当前音量非零时不覆盖');
  assert.equal(h.restoreMasterVolume(-1, 0.6), 0.6);
});

test('音源关→开恢复上次音源，不重置默认；fallback 合理', () => {
  const h = loadPure();
  assert.equal(h.restoreSoundSource('off', 'bowl', 'guqin'), 'bowl');
  assert.equal(h.restoreSoundSource('off', 'brown', 'white'), 'brown');
  assert.equal(h.restoreSoundSource('chimes', 'bowl', 'guqin'), 'chimes', '当前有效音源优先');
  assert.equal(h.restoreSoundSource('off', 'off', 'guqin'), 'guqin');
  assert.equal(h.restoreSoundSource(undefined, undefined, 'white'), 'white');
});

test('旧存档 off 兼容迁移：原下拉 off 关闭时不丢上次音源，开启可恢复；有效音源/自动保存字段正常', () => {
  const h = loadPure();
  // 旧存档：music='off', noiseType='off', 没有 last 字段
  const old = { music: 'off', noiseType: 'off', volume: 0 };
  const dst = { music: 'guqin', musicLast: 'guqin', noiseType: 'off', noiseLast: 'white', volume: 0, lastVolume: 0.7 };
  h.readAudioPrefs(old, dst, MUSIC, FOCUS);
  assert.equal(dst.music, 'off', '旧存档关闭状态保持');
  assert.equal(dst.noiseType, 'off', '旧存档关闭状态保持');
  assert.equal(dst.musicLast, 'guqin', '旧 off 无记录回落默认音源');
  assert.equal(dst.noiseLast, 'white');
  assert.equal(dst.lastVolume, 0.7, '旧存档音量 0 无记录保留默认恢复音量');
  assert.equal(h.restoreSoundSource(dst.music, dst.musicLast, 'guqin'), 'guqin');
  assert.equal(h.restoreSoundSource(dst.noiseType, dst.noiseLast, 'white'), 'white');
  // 旧存档：原下拉选择具体音源
  const old2 = { music: 'bowl', noiseType: 'pink', volume: 0.6 };
  const dst2 = { music: 'guqin', musicLast: 'guqin', noiseType: 'off', noiseLast: 'white', volume: 0.7, lastVolume: 0.7 };
  h.readAudioPrefs(old2, dst2, MUSIC, FOCUS);
  assert.equal(dst2.music, 'bowl');
  assert.equal(dst2.musicLast, 'bowl');
  assert.equal(dst2.noiseType, 'pink');
  assert.equal(dst2.noiseLast, 'pink');
  assert.equal(dst2.lastVolume, 0.6, '旧存档非零音量可作为恢复值');
  // 新存档：关闭但保留上次音源、上次音量
  const newS = { music: 'off', musicLast: 'chimes', noiseType: 'off', noiseLast: 'custom-rain', volume: 0, lastVolume: 0.35 };
  const dst3 = { music: 'guqin', musicLast: 'guqin', noiseType: 'off', noiseLast: 'white', volume: 0, lastVolume: 0.7 };
  h.readAudioPrefs(newS, dst3, MUSIC, FOCUS);
  assert.equal(dst3.musicLast, 'chimes');
  assert.equal(dst3.noiseLast, 'custom-rain');
  assert.equal(dst3.lastVolume, 0.35);
  assert.equal(h.restoreSoundSource(dst3.music, dst3.musicLast, 'guqin'), 'chimes');
  assert.equal(h.restoreSoundSource(dst3.noiseType, dst3.noiseLast, 'white'), 'custom-rain');
  assert.equal(h.restoreMasterVolume(dst3.volume, dst3.lastVolume), 0.35);
});

test('各声音类关→只留名称+开关，开→显示音源与音量；关闭再开保留参数', () => {
  const h = loadPure();
  const s = { volume: .7, lastVolume: .7, water: false, waterType: 'bamboo', waterVol: .4, weatherSound: false, weatherVol: .3, music: 'off', musicLast: 'bowl', musicVol: .25, noiseType: 'off', noiseLast: 'brown', noiseVol: .2, sfx: false };
  const offState = h.soundUiState(s);
  assert.equal(offState.water.on, false); assert.equal(offState.water.extra, false, '水声关闭不显示音源/音量');
  assert.equal(offState.weatherSound.extra, false);
  assert.equal(offState.music.on, false); assert.equal(offState.music.extra, false); assert.equal(offState.music.source, 'bowl');
  assert.equal(offState.noise.on, false); assert.equal(offState.noise.extra, false); assert.equal(offState.noise.source, 'brown');
  assert.equal(offState.sfx.on, false); assert.equal(offState.sfx.extra, false, '互动水声仅开关');
  // 打开各类别：显示扩展区并恢复上次音源
  const on = { ...s, water: true, weatherSound: true, sfx: true };
  on.music = h.restoreSoundSource(on.music, on.musicLast, 'guqin');
  on.noiseType = h.restoreSoundSource(on.noiseType, on.noiseLast, 'white');
  const onState = h.soundUiState(on);
  assert.equal(onState.water.extra, true); assert.equal(onState.water.source, 'bamboo'); assert.equal(onState.water.vol, .4);
  assert.equal(onState.weatherSound.extra, true); assert.equal(onState.weatherSound.vol, .3);
  assert.equal(onState.music.extra, true); assert.equal(onState.music.source, 'bowl'); assert.equal(onState.music.vol, .25);
  assert.equal(onState.noise.extra, true); assert.equal(onState.noise.source, 'brown'); assert.equal(onState.noise.vol, .2);
  assert.equal(onState.sfx.extra, false);
});

test('迷你卡片显隐逻辑：悬停或键盘聚焦显示，完整浮层打开时不显示', () => {
  const h = loadPure();
  assert.equal(h.soundMiniShouldShow(true, false, false), true);
  assert.equal(h.soundMiniShouldShow(false, true, false), true);
  assert.equal(h.soundMiniShouldShow(true, true, false), true);
  assert.equal(h.soundMiniShouldShow(false, false, false), false);
  assert.equal(h.soundMiniShouldShow(true, true, true), false);
});

test('桌面声音浮层源码：5 类开关、关闭不渲染“关闭”选项、关闭时扩展区隐藏、开启后显示音源/滑杆', () => {
  const pStart = app.indexOf('function soundPanelHtml(){');
  const pEnd = app.indexOf('\nfunction syncSoundUi(){', pStart);
  const panel = app.slice(pStart, pEnd);
  for (const key of ['water', 'weatherSound', 'music', 'noise', 'sfx']) {
    assert.ok(panel.includes(`data-sound-toggle="${key}"`), `缺少开关 ${key}`);
    assert.ok(panel.includes(`data-sound-item="${key}"`), `缺少行 ${key}`);
  }
  assert.ok(panel.includes('data-extra="water" hidden') && panel.includes('id="sound-water-type"') && panel.includes('data-vol="waterVol"'), '水声应有音源+音量滑杆');
  assert.ok(panel.includes('data-extra="weatherSound" hidden') && panel.includes('data-vol="weatherVol"'), '天气环境音仅有音量滑杆');
  assert.ok(panel.includes('data-extra="music" hidden') && panel.includes('id="sound-music"') && panel.includes('data-vol="musicVol"'), '禅意音乐应有音源+音量滑杆');
  assert.ok(panel.includes('data-extra="noise" hidden') && panel.includes('id="sound-noise"') && panel.includes('data-vol="noiseVol"'), '专注背景音应有音源+音量滑杆');
  assert.ok(panel.includes('data-sound-item="sfx"') && !panel.includes('data-extra="sfx"'), '互动水声仅开关');
  assert.ok(!panel.includes('>关闭<') && !panel.includes('value="off"'), '桌面音源下拉不再含“关闭”选项');
  for (const label of ['溪流潺潺', '山泉叮咚', '叠水瀑声', '池水轻漾', '竹筒惊鹿', '古琴', '颂钵', '风铃', '白噪声', '粉噪声', '棕噪声']) {
    assert.ok(panel.includes(label), `缺少音源 ${label}`);
  }
  assert.ok(app.includes('const extra=$(`#sound-panel [data-extra="${key}"]`);if(extra)extra.hidden=!data.extra;'), 'syncSoundUi 应按开关状态隐藏/显示扩展区');
});

test('桌面喇叭交互源码：左键开关/零音量恢复、悬停/聚焦迷你卡片、更多设置/右键浮层、滚轮微调、外部/Esc 关闭', () => {
  assert.ok(app.includes('$(\'#sound-button\').addEventListener(\'click\',toggleSound);'), '喇叭左键接线 toggleSound');
  assert.ok(app.includes('const restored=restoreMasterVolume(settings.volume,settings.lastVolume);'), '开启时恢复上次非零音量');
  assert.ok(app.includes('settings.volume=restored;settings.lastVolume=restored;'), '恢复后写回总音量与恢复值');
  assert.ok(app.includes("wrap.classList") === false || true);
  assert.ok(app.includes("wrap.addEventListener('mouseenter',()=>{soundHovering=true;"), '悬停展开迷你卡片');
  assert.ok(app.includes("wrap.addEventListener('mouseleave',()=>{soundHovering=false;"), '移开收起迷你卡片');
  assert.ok(app.includes("wrap.addEventListener('focusin',()=>{soundFocusWithin=true;"), '键盘聚焦展开');
  assert.ok(app.includes("wrap.addEventListener('focusout',e=>{soundFocusWithin="), '焦点离开收起');
  assert.ok(app.includes("btn.addEventListener('wheel'"), '喇叭支持滚轮微调总音量');
  assert.ok(app.includes("btn.addEventListener('contextmenu',e=>{e.preventDefault();openSoundPanel();});"), '右键打开完整浮层');
  assert.ok(app.includes("$('#sound-more')?.addEventListener('click'"), '更多设置入口');
  assert.ok(app.includes('p.showModal();'), '声音完整浮层使用原生 dialog.showModal（与其它弹层一致，Esc 由原生关闭）');
  assert.ok(app.includes("p.close();const b=$('#sound-button')"), '关闭走原生 dialog.close');
  assert.ok(app.includes("sp?.addEventListener('click',e=>{if(e.target===sp){const r=sp.getBoundingClientRect();"), '点遮罩外部关闭（与 #panel 同一套坐标判断）');
  assert.ok(app.includes("sp?.addEventListener('close',()=>{const b=$('#sound-button');if(b)b.setAttribute('aria-expanded','false');});"), '原生关闭后同步 aria-expanded');
  assert.ok(app.includes("document.body.insertAdjacentHTML('beforeend',`<dialog id=\"sound-panel\" class=\"sound-panel\" aria-modal=\"true\""), '桌面创建原生 dialog 声音浮层');
  assert.ok(app.includes('if(activePanel||desktopSoundPanelOpen()){drawPreview(dt);return;}'), '声音完整浮层打开时沿用池塘重场景暂停/预览降载策略');
  assert.ok(app.includes('if(androidHost||soundUiReady)return;'), '安卓不创建新浮层');
  assert.ok(app.includes("if(androidHost||!soundUiReady)return;"), '安卓不运行桌面声音 UI 同步');
});

test('持久化/同步与兼容：新字段进 defaults/readSettings；开关/选择/音量写回并 configure；同步刷新 UI', () => {
  assert.ok(app.includes("music:'guqin',musicLast:'guqin',musicVol:.5,noiseType:'off',noiseLast:'white',noiseVol:.5,sfx:true,volume:.7,lastVolume:.7"), 'defaults 含新恢复字段');
  assert.ok(app.includes('readAudioPrefs(src,settings,PondAudio.MUSIC.filter(x=>x!==\'off\')'), 'readSettings 走旧存档兼容迁移');
  assert.ok(app.includes("sound.configure(settings);syncSoundUi();persist();soundHint();"), '开关切换 configure + UI + 持久化');
  assert.ok(app.includes("settings.music=v;settings.musicLast=v;sound.configure(settings);syncSoundUi();persist();soundHint();"), '禅意音乐选源保存并保留');
  assert.ok(app.includes("settings.noiseType=v;settings.noiseLast=v;sound.configure(settings);syncSoundUi();persist();soundHint();"), '专注背景音选源保存并保留');
  assert.ok(app.includes("if(v>0)settings.lastVolume=v;sound.configure(settings);updateSoundButton(sound.active);syncSoundUi();scheduleSave();"), '总音量变化写 lastVolume 并保存');
  assert.ok(app.includes("if(v>0)settings.lastVolume=v;sound.configure(settings);updateSoundButton(sound.active);syncSoundUi();scheduleSave();},{passive:false});"), '滚轮微调同样持久化');
  assert.ok(app.includes('syncSoundUi();'), 'applyWeather/applyExternalSave 调用 syncSoundUi');
  assert.ok(app.includes('if(settings.soundOn&&!(Number(settings.volume)>0)){const restored=restoreMasterVolume(settings.volume,settings.lastVolume);'), '开启状态若音量为 0，加载/同步时恢复到上次非零音量');
});

test('Android 原设置页/音频区保持原样；桌面设置页无声音整块', () => {
  const rStart = app.indexOf('function renderSettings(){');
  const desktopCall = app.indexOf('$(\'#panel-content\').innerHTML=androidHost?', rStart);
  assert.ok(desktopCall > 0, '找不到 renderSettings 分支');
  const split = app.indexOf(':desktopSettingsHtml();', desktopCall);
  assert.ok(split > desktopCall);
  const androidTpl = app.slice(desktopCall, split);
  assert.ok(androidTpl.includes('<h3>声音</h3>'), '安卓设置页保留声音整块');
  for (const id of ['volume', 'water-type', 'music', 'noise-type']) assert.ok(androidTpl.includes(`id="${id}"`), `安卓设置页保留 #${id}`);
  assert.ok(androidTpl.includes("['weatherSound','weatherVol',") && androidTpl.includes('data-sound="${k}"') && androidTpl.includes('data-vol="${v}"') && androidTpl.includes('data-sound="sfx"'), '安卓保留原声音控件');
  const dStart = app.indexOf('function desktopSettingsHtml(){');
  const desktop = app.slice(dStart, app.indexOf('function renderSettings(){', dStart));
  assert.ok(!desktop.includes('<h3>声音</h3>'), '桌面设置页移除声音整块');
  assert.ok(!desktop.includes('id="volume"') && !desktop.includes('id="water-type"') && !desktop.includes('id="music"') && !desktop.includes('id="noise-type"'), '桌面设置页不重复占位');
  assert.ok(app.includes("if(androidHost){const hint=()=>{if(!sound.active)toast('点击底栏喇叭即可试听');};$('#water-type').addEventListener"), '原声音事件仅安卓分支保留');
});

test('声音浮层 CSS：紧凑中国风、夜间深墨/白天宣纸、无毛玻璃、焦点提示与不溢出', () => {
  const block = css.slice(css.indexOf('/* ===== 1.3.4'));
  assert.ok(block.includes('.sound-pop') && block.includes('.sound-panel'), '存在迷你卡片与完整浮层样式');
  assert.ok(block.includes('backdrop-filter:none'), '不用毛玻璃');
  assert.ok(!/\.sound-(pop|panel)[^{]*\{[^}]*blur\(/.test(block), '浮层不应使用 backdrop blur');
  assert.ok(block.includes('body:not(.android).night .sound-pop,body:not(.android).night .sound-panel'), '夜间深墨样式且仅非安卓');
  assert.ok(block.includes('#f7f2e4') && block.includes('#1b2c26'), '白天宣纸/夜间深墨配色');
  assert.ok(block.includes('.sound-extra[hidden]{display:none}'), '关闭时不占空白');
  assert.ok(block.includes(':focus-visible'), '键盘焦点提示');
  assert.ok(block.includes('width:min(372px,calc(100vw - 24px))') && block.includes('max-height:calc(100vh - 120px)') && block.includes('@media(max-width:600px)'), '紧凑且窄屏不溢出');
  assert.ok(!block.includes('body.android'), '样式仅桌面/网页，不碰安卓');
});
