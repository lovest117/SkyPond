// 1.3.3：夜间/沉浸视觉改版 + 诗词位置设置 + 夜间省电增强 + 设置页精简（仅 Windows/网页）。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

function loadPure() {
  const m = app.match(/\/\/ ===== 安卓时间卡布局：纯函数区[\s\S]*?\/\/ ===== 纯函数区结束 =====/);
  assert.ok(m, '找不到纯函数区标记');
  return vm.runInNewContext('(function(){' + m[0] + '\nreturn {normalizeVersePos};})()', {});
}

test('诗词位置纯函数：默认/缺省/非法值一律靠右，仅 left/hidden 生效', () => {
  const h = loadPure();
  assert.equal(h.normalizeVersePos('right'), 'right');
  assert.equal(h.normalizeVersePos('left'), 'left');
  assert.equal(h.normalizeVersePos('hidden'), 'hidden');
  assert.equal(h.normalizeVersePos(undefined), 'right', '旧存档缺省取靠右');
  assert.equal(h.normalizeVersePos(null), 'right');
  assert.equal(h.normalizeVersePos(''), 'right');
  assert.equal(h.normalizeVersePos('center'), 'right', '非法值回落靠右');
  assert.equal(h.normalizeVersePos('LEFT'), 'right');
});

test('诗词位置持久化与跨窗口同步：defaults/readSettings/applyExternalSave/监听器接线', () => {
  assert.ok(app.includes("versePos:'right',"), 'defaults 应含 versePos:"right"');
  assert.ok(app.includes('settings.versePos=normalizeVersePos(src.versePos);'), 'readSettings 应读取并归一化 versePos');
  assert.ok(app.includes("document.body.dataset.versePos=pos;"), 'applyVersePos 应写入 body dataset 供 CSS 使用');
  assert.ok(app.includes("const sel=$('#verse-pos');if(sel&&sel.value!==pos)sel.value=pos;"), '跨窗口同步后应刷新打开中的下拉');
  assert.ok(app.includes('readSettings(s.settings);applyClockLayout();applyVersePos();'), 'applyExternalSave 应同步诗词位置');
  assert.ok(app.includes("$('#verse-pos')?.addEventListener('change',e=>{settings.versePos=normalizeVersePos(e.target.value);applyVersePos();persist();});"), '切换诗词位置应立即生效并持久化/广播');
});

test('诗词位置仅非安卓生效：安卓分支早退、安卓模板不出现该设置、原印章仍留给安卓', () => {
  assert.ok(app.includes('function applyVersePos(){if(androidHost)return;'), 'applyVersePos 在安卓端应直接返回');
  const dStart = app.indexOf('function desktopSettingsHtml(){');
  const rStart = app.indexOf('function renderSettings(){');
  assert.ok(dStart > 0 && rStart > dStart, '找不到桌面设置模板分支');
  const desktop = app.slice(dStart, rStart);
  const rEnd = app.indexOf(':desktopSettingsHtml();', rStart);
  assert.ok(rEnd > rStart, '找不到桌面/安卓模板分支连接点');
  const android = app.slice(rStart, rEnd);
  assert.ok(desktop.includes('id="verse-pos"'), '桌面设置页应有诗词位置下拉');
  assert.ok(desktop.includes('>靠右</option>') && desktop.includes('>靠左</option>') && desktop.includes('>隐藏</option>'), '选项文案应为 靠右/靠左/隐藏');
  assert.ok(!android.includes('verse-pos'), '安卓设置模板不得出现诗词位置设置');
  assert.ok(!android.includes('desktopSettingsHtml'), '安卓模板内不得引用桌面设置');
  assert.ok(android.includes('<p class="description">将这半亩方塘，变成你独有的天光云影。</p>'), '安卓模板保留既有权重文案');
  assert.ok(!android.includes('dialog-footer'), '安卓模板不得保留桌面快捷键 footer');
  assert.ok(!android.includes('Esc') && !android.includes('全屏观鱼'), '安卓模板不得出现 ESC/键盘快捷键文案与全屏观鱼入口');
  assert.ok(desktop.includes('<p class="description settings-lead">将这半亩方塘，变成你独有的天光云影。</p>'), '桌面设置页应恢复标题下引导句原文');
  assert.ok(!desktop.includes('dialog-footer'), '桌面设置页去掉底部常驻 footer');
  assert.ok(desktop.includes('<details class="settings-help">'), '长提示收进可折叠帮助');
  assert.ok(html.includes('<img class="verse-seal" src="assets/seal.webp"'), '桌面诗词应使用原印章 assets/seal.webp');
  assert.ok(html.includes('<i>半 亩</i>'), '安卓原有文字印节点保留');
  assert.ok(css.includes('.verse-seal{display:none}'), '原印章图片默认隐藏，不影响安卓');
  assert.ok(css.includes('body.android .verse .verse-seal{display:block;'), '安卓端恢复显示原印章朱印（复用 assets/seal.webp，不重画）');
});

test('设置页瘦身：桌面每项可见说明 ≤10 字，功能控件保持齐全（声音整块已移出）', () => {
  const rStart = app.indexOf('function desktopSettingsHtml(){');
  const desktop = app.slice(rStart, app.indexOf('function renderSettings(){', rStart));
  for (const s of [...desktop.matchAll(/<small(?: title="[^"]*")?>([^<${}]*|[^<]*\$\{d\}[^<]*)<\/small>/g)].map(m => m[1])) {
    if (s.includes('${')) continue;
    assert.ok([...s].length <= 10, `说明过长：${s}（${[...s].length} 字）`);
  }
  for (const id of ['next-verse', 'verse-pos', 'swim-speed', 'quality']) {
    assert.ok(desktop.includes(`id="${id}"`), `桌面设置缺少控件 #${id}`);
  }
  assert.ok(!desktop.includes('id="fullscreen"'), '桌面设置页不应再有「全屏观鱼」按钮');
  assert.ok(!desktop.includes('全屏观鱼'), '桌面设置页不应出现「全屏观鱼」文案');
  assert.ok(desktop.includes('form-actions form-actions-note') && desktop.includes('自动保存在本机'), '「自动保存在本机」行仍保留且整理为单行');
  const androidTplStart = app.indexOf('function renderSettings(){');
  const androidTpl = app.slice(androidTplStart, app.indexOf(':desktopSettingsHtml();', androidTplStart));
  assert.ok(!androidTpl.includes('id="fullscreen"') && !androidTpl.includes('全屏观鱼'), '安卓设置页不再出现桌面全屏观鱼按钮');
  for (const key of ['turtles', 'crabs', 'silverCarp', 'butterflies', 'names', 'weatherFloat']) {
    assert.ok(desktop.includes(`['${key}',`), `桌面设置缺少勾选项 ${key}`);
  }
  assert.ok(!desktop.includes('<h3>声音</h3>'), '桌面设置页不应再有声音整块');
  for (const id of ['volume', 'water-type', 'music', 'noise-type']) {
    assert.ok(!desktop.includes(`id="${id}"`), `桌面设置页不应再重复占位 #${id}`);
  }
  assert.ok(!desktop.includes('data-sound=') && !desktop.includes('data-vol='), '桌面设置页不应再保留旧声音控件');
  assert.ok(desktop.includes('底栏喇叭：左键开关声音'), '桌面帮助中应提示声音入口');
  assert.ok(desktop.includes('title="节能模式限制至 30 帧；入夜自动切到节能档，可手动改回 60 帧"'), '画面品质长说明收进 title');
});

test('夜间/沉浸视觉 CSS：深墨哑光两栏紧凑卡 + 无毛玻璃 + 隐藏多余子项', () => {
  const marker = css.indexOf('/* ===== 1.3.3');
  assert.ok(marker > 0, '缺少 1.3.3 样式段');
  const block = css.slice(marker);
  const old = css.slice(0, marker);
  assert.ok(!old.includes('data-verse-pos'), '不应改写旧样式段（安卓与旧规则保持原样）');
  assert.ok(!block.includes('body.android'), '1.3.3 样式不得出现 body.android 选择器');
  assert.ok(block.includes('linear-gradient(178deg,#1b2c26 0%,#15251f 100%)'), '夜间精简卡应为深墨绿渐变');
  assert.ok(block.includes('backdrop-filter:none!important'), '精简卡不得使用毛玻璃');
  assert.ok(block.includes('width:max-content'), '卡片宽度应贴合内容，无右侧空白');
  assert.ok(block.includes('grid-template-columns:auto auto'), '精简卡应为横向两栏网格');
  assert.ok(block.includes('font-size:34px'), '大号时间约 34px');
  assert.ok(block.includes('font-size:14px') && block.includes('font-size:13.5px') && block.includes('font-size:15.5px'), '日期/农历/天气字号层级');
  assert.ok(block.includes('border-radius:10px'), '10px 小圆角');
  assert.ok(!block.includes('#d9e2daa6'), '不再使用旧亮灰毛玻璃底色');
  for (const part of ['.wf-gear', '#solar-term', '.daily-quote', '.wf-foot']) {
    assert.ok(block.includes(part), `精简卡应隐藏 ${part}`);
  }
  assert.ok(block.includes('.wf-side{display:flex'), '普通态右侧两行包装保持原横排');
});

test('诗词 CSS：右侧安静区默认、两列等长对齐、原印章居中在正下方', () => {
  const block = css.slice(css.indexOf('/* ===== 1.3.3'));
  assert.ok(block.includes('body:not(.android) .verse{'), '诗词新样式应仅作用于非安卓');
  assert.ok(block.includes('right:clamp(300px,22vw,456px)'), '默认位于右侧安静区');
  assert.ok(block.includes('grid-template-columns:auto auto'), '两列网格布局');
  assert.ok(block.includes('grid-column:2;grid-row:1') && block.includes('grid-column:1;grid-row:1'), '两列顶底对齐，右列先读');
  assert.ok(block.includes('writing-mode:vertical-rl'), '竖排');
  assert.ok(block.includes('font-size:23px'), '字号约 23px');
  assert.ok(block.includes('rgba(246,236,216,.82)'), '暖米白约 82% 不透明度');
  assert.ok(block.includes('width:40px;height:40px;margin-top:15px') && block.includes('grid-column:1/-1;grid-row:2;justify-self:center'), '原印章 40px 居中挂在两列诗正下方');
  assert.ok(block.includes('filter:brightness(.88) saturate(.84) contrast(.98)'), '夜间轻微压暗/降饱和保留双鲤');
  assert.ok(block.includes('body:not(.android)[data-verse-pos="left"] .verse'), '靠左位置规则');
  assert.ok(block.includes('body:not(.android)[data-verse-pos="hidden"] #verse{display:none!important}'), '隐藏位置规则');
});

test('退出按钮 CSS：深墨半透明胶囊、可读克制（不再 45% 透明）', () => {
  const block = css.slice(css.indexOf('/* ===== 1.3.3'));
  assert.ok(block.includes('body:not(.android) .zen-exit{'), '仅非安卓新样式');
  assert.ok(block.includes('background:rgba(21,37,31,.82)'), '深墨半透明底');
  assert.ok(block.includes('border:1px solid rgba(226,208,172,.46)'), '暖米细描边');
  assert.ok(block.includes('opacity:.94'), '清晰可读，不透明度约 .94');
  assert.ok(block.includes('backdrop-filter:none'), '无毛玻璃');
});

test('夜间省电增强：鱼名标签节能降频、面板打开跳过重场景绘制、保持 30/60 帧口径', () => {
  assert.ok(app.includes("if(effectiveQuality()!=='eco'||(labelTick++%3)===0)drawLabels();"), '节能档鱼名标签降低重绘频率');
  assert.ok(app.includes('if(activePanel||desktopSoundPanelOpen()){drawPreview(dt);return;}'), '面板/声音完整浮层打开时跳过场景模拟/渲染，保留预览降载');
  assert.ok(app.includes("const frameInterval=1000/Math.min(hostFps,effectiveQuality()==='eco'?30:60)"), '保持夜间 30 帧与手选 60 帧口径');
  assert.ok(app.includes("if(effectiveQuality()!=='eco'||(labelTick++%3)===0)drawLabels();\n  drawPreview(dt);"), '面板预览与标签重绘在主线程序列');
});

test('版本与缓存令牌：Windows 1.3.8 / 缓存 136 一致；Android 1.3.3/21（缓存令牌不动）', () => {
  const v = JSON.parse(fs.readFileSync(path.join(root, 'version.json'), 'utf8'));
  assert.equal(v.version, '1.3.8');
  assert.equal(v.android.versionName, '1.3.3');
  assert.equal(v.android.versionCode, 21);
  assert.equal(v.windows.fileVersion, '1.3.8.0');
  const tokens = [...html.matchAll(/\?v=([0-9]+)/g)].map(m => m[1]);
  assert.ok(tokens.length >= 8, '静态资源应带缓存令牌');
  assert.deepEqual([...new Set(tokens)], ['136'], 'index.html 缓存令牌应统一为 136');
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  assert.ok(sw.includes("const V = '136';"), 'sw.js 缓存版本应与 index.html 一致');
  assert.ok(sw.includes("'/assets/seal.webp', '/assets/seal-128.webp'"), '预缓存保留原印章资源');
});
