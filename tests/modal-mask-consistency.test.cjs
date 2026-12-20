const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

const marker = '/* ===== 1.3.5（仅 Windows/网页）：统一轻墨无模糊弹层遮罩 ===== */';
const blockStart = css.indexOf(marker);
const block = blockStart >= 0 ? css.slice(blockStart) : '';
const base = blockStart >= 0 ? css.slice(0, blockStart) : css;

test('1.3.5 共享遮罩 token：白天/夜间统一轻墨半透明色，透明度克制且夜间更深', () => {
  assert.ok(block.includes(marker), '缺少 1.3.5 遮罩样式段');
  const day = block.match(/--modal-ink-day:\s*rgba\(([^)]+)\)/);
  const night = block.match(/--modal-ink-night:\s*rgba\(([^)]+)\)/);
  assert.ok(day && night, '缺少白天/夜间遮罩共享变量');
  const alpha = m => Number(m[1].split(',').pop().trim());
  assert.ok(alpha(day) >= .32 && alpha(day) <= .56, `白天遮罩透明度应克制：${alpha(day)}`);
  assert.ok(alpha(night) >= .45 && alpha(night) <= .72, `夜间遮罩透明度应克制：${alpha(night)}`);
  assert.ok(alpha(night) > alpha(day), '夜间遮罩应比白天更深');
  assert.ok(block.includes('body:not(.android){--modal-ink-day:rgba(20,38,32,.44);--modal-ink-night:rgba(6,16,13,.58);--modal-backdrop:var(--modal-ink-day)}'), '白天共享 --modal-backdrop 指向轻墨 token');
  assert.ok(block.includes('body:not(.android).night{--modal-backdrop:var(--modal-ink-night)}'), '夜间 --modal-backdrop 统一切到夜间轻墨 token');
});

test('1.3.5 所有桌面弹层遮罩（池塘设置/锦鲤/四时 dialog、loop 录制、声音完整浮层）使用同一 token 且无 backdrop-filter 模糊', () => {
  const rules = [...block.matchAll(/([^{}]*::backdrop[^{}]*)\{([^}]*)\}/g)].flatMap(m => m[1].split(',').map(sel => ({ sel: sel.replace(/\s+/g, ' ').trim(), body: m[2] })));
  assert.ok(rules.length >= 3, '应覆盖通用 dialog、loop-overlay、sound-panel 三类遮罩');
  const joinedSel = rules.map(r => r.sel).join(',');
  assert.ok(joinedSel.includes('body:not(.android) dialog::backdrop'), '缺 desktop dialog::backdrop 覆盖（覆盖 #panel 的池塘设置/锦鲤/四时）');
  assert.ok(joinedSel.includes('body:not(.android) dialog.loop-overlay::backdrop'), '缺 desktop loop-overlay::backdrop 覆盖');
  assert.ok(joinedSel.includes('body:not(.android) dialog.sound-panel::backdrop'), '缺 desktop sound-panel::backdrop 覆盖');
  for (const r of rules) {
    assert.ok(r.sel.startsWith('body:not(.android)'), `遮罩规则必须仅桌面生效：${r.sel}`);
    assert.ok(r.body.includes('background:var(--modal-backdrop)!important'), `遮罩必须用共享变量：${r.sel}`);
    assert.ok(r.body.includes('background-color:var(--modal-backdrop)!important'), `遮罩背景色必须用共享变量：${r.sel}`);
    assert.ok(r.body.includes('backdrop-filter:none!important') && r.body.includes('-webkit-backdrop-filter:none!important'), `遮罩必须去掉模糊：${r.sel}`);
    assert.ok(!/blur\s*\(/.test(r.body), `遮罩规则中不得残留 blur：${r.sel}`);
  }
  assert.ok(!/::backdrop[^{]*\{[^}]*blur\s*\(/.test(block), '1.3.5 桌面遮罩段不得出现任何 blur');
});

test('1.3.5 Android 遮罩与原规则不变：桌面覆盖全部限定 body:not(.android)，基础规则未改', () => {
  assert.ok(base.includes('dialog::backdrop{background:#193b3447;backdrop-filter:blur(7px)}'), '安卓沿用的基础 dialog::backdrop 规则应保持原样');
  assert.ok(base.includes('dialog.loop-overlay::backdrop{background:rgba(18,32,27,.58);backdrop-filter:blur(6px)}'), '安卓沿用的 loop 遮罩规则应保持原样');
  assert.ok(!/body\.android[^{]*::backdrop/.test(block), '不得为 Android 新增或改写遮罩');
  for (const rule of block.split('}')) {
    if (rule.includes('::backdrop')) assert.ok(rule.includes('body:not(.android)'), '桌面遮罩必须带 body:not(.android) 作用域');
  }
});

test('1.3.5 声音完整浮层与池塘设置/锦鲤/四时使用同一套 dialog 遮罩与开合行为', () => {
  assert.ok(html.includes('<dialog id="panel" aria-labelledby="panel-title">'), '#panel 仍为原生 dialog');
  assert.ok(app.includes("const mk=(id,html)=>{const d=document.createElement('dialog');d.id=id;d.className='loop-overlay';"), 'loop 录制弹层仍为原生 dialog');
  assert.ok(app.includes("document.body.insertAdjacentHTML('beforeend',`<dialog id=\"sound-panel\" class=\"sound-panel\" aria-modal=\"true\" aria-labelledby=\"sound-panel-title\">"), '声音完整浮层改为原生 dialog');
  assert.ok(!app.includes('<section id="sound-panel"'), '不再使用自绘 section 浮层');
  assert.ok(app.includes('function desktopSoundPanelOpen(){const p=$(\'#sound-panel\');return !!(p&&p.open);}'), '声音浮层以 dialog.open 判断开合');
  assert.ok(app.includes('hideSoundMini();syncSoundUi();p.showModal();'), '声音完整浮层用 showModal 打开，共用原生遮罩与 inert/Esc 行为');
  assert.ok(app.includes("p.close();const b=$('#sound-button')"), '声音完整浮层用 dialog.close 关闭');
  // 与 #panel 相同的遮罩外点击关闭判定
  const panelClick = app.includes("dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});");
  const soundClick = app.includes("sp?.addEventListener('click',e=>{if(e.target===sp){const r=sp.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeSoundPanel(false);}});");
  assert.ok(panelClick && soundClick, '声音浮层与 #panel 必须使用同一套遮罩外点击关闭规则');
  assert.ok(!app.includes("if(desktopSoundPanelOpen()){e.preventDefault();e.stopPropagation();closeSoundPanel(true);}"), '不再自行拦截 Esc，交回原生 dialog 行为（与 #panel 一致）');
  assert.ok(app.includes("if(e.key==='Escape'&&!dialog.open&&!desktopSoundPanelOpen())setZen(false);"), '声音浮层打开时 Esc 不误触退出沉浸');
  assert.ok(app.includes("if(e.key.toLowerCase()==='h'&&!dialog.open&&!desktopSoundPanelOpen())setZen(!zen);"), '声音浮层打开时 H 不误触隐藏界面');
});

test('1.3.5 声音浮层面板本体仍为宣纸/深墨哑光无毛玻璃；打开时沿用池塘降载/暂停重场景策略', () => {
  assert.ok(block.includes('body:not(.android) dialog.sound-panel{position:fixed;inset:auto 24px 96px auto;margin:0;'), '声音 dialog 定位在右下，不挡池塘中央');
  assert.ok(block.includes('backdrop-filter:none;-webkit-backdrop-filter:none'), '面板本体无毛玻璃');
  assert.ok(block.includes('background:linear-gradient(178deg,#f7f2e4 0%,#efe7d5 100%)'), '白天宣纸哑光');
  assert.ok(block.includes('body:not(.android).night dialog.sound-panel{background:linear-gradient(178deg,#1b2c26 0%,#15251f 100%)'), '夜间深墨哑光');
  assert.ok(app.includes('if(activePanel||desktopSoundPanelOpen()){drawPreview(dt);return;}'), '声音完整浮层打开时与设置弹层一样暂停池塘重场景、只走预览降载');
  assert.ok(app.includes("dialog.addEventListener('close',()=>{activePanel='';previewCanvas=null;previewFish=null;citySearchController?.abort();});"), '原 dialog 关闭清理策略保持');
});
