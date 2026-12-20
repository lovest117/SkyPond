// 1.3.8 命名：Windows/网页端「我的锦鲤」统一改为两字「锦鲤」，Android 保持原「我的锦鲤」不变。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const app = read('app.js'), html = read('index.html'), css = read('style.css'), readme = read('README.md'), features = read('docs/features.md');

test('1.3.8 Windows/网页底栏与面板静态文案统一「锦鲤」，无残留「我的锦鲤」', () => {
  assert.ok(html.includes('<button class="dock-button" data-panel="fish"><span data-icon="fish"></span><span>锦鲤</span></button>'), 'Dock 锦鲤按钮应为两字「锦鲤」');
  assert.ok(html.includes('<h2 id="panel-title">锦鲤</h2>'), '面板默认标题应为「锦鲤」');
  assert.ok(!html.includes('我的锦鲤'), 'index.html 不应残留「我的锦鲤」');
  assert.ok(!css.includes('我的锦鲤'), 'style.css 注释不应残留旧称');
  // 与投喂/撩拨/落花/四时一致的两字入口
  for (const label of ['投喂', '落花', '四时']) assert.ok(html.includes(`>${label}<`), `入口 ${label} 保持两字`);
  assert.ok(/body:not\(\.android\) \.dock-skill\{min-width:74px;justify-content:center\}/.test(css), '切换按钮固定最小宽度，文案变化不抖动');
});

test('1.3.3 openPanel 实际行为：Windows/网页与 Android 标题均为两字「锦鲤」', () => {
  const start = app.indexOf('function openPanel(type){');
  const end = app.indexOf('\nfunction thumbnail(', start);
  assert.ok(start > 0 && end > start, '找不到 openPanel');
  const fn = app.slice(start, end);
  function run(androidHost) {
    const nodes = { '#panel-title': { textContent: '' }, '#panel-eyebrow': { textContent: '' } };
    const dialog = { open: true, showModal() { throw new Error('不应重复 showModal'); } };
    const ctx = vm.createContext({
      androidHost, dialog, activePanel: null, previewCanvas: null, previewFish: null,
      $: sel => nodes[sel] || null,
      renderFish() {}, renderWeather() {}, renderSettings() {},
      requestAnimationFrame: fn => 0, setTimeout: fn => 0, clearTimeout() {},
      console,
    });
    vm.runInContext('(' + fn + ')(\'fish\')', ctx);
    return { title: nodes['#panel-title'].textContent, eyebrow: nodes['#panel-eyebrow'].textContent, activePanel: ctx.activePanel };
  }
  const desktop = run(false);
  assert.equal(desktop.title, '锦鲤', 'Windows/网页打开锦鲤面板标题应为「锦鲤」');
  assert.equal(desktop.eyebrow, 'MEET YOUR LITTLE FRIENDS');
  const android = run(true);
  assert.equal(android.title, '锦鲤', 'Android 1.3.3 起统一为两字「锦鲤」，不再用「我的锦鲤」');
  // app.js 中「我的锦鲤」只允许出现在注释里；用户可见路径不得残留旧称。
  const oldLines = app.split('\n').filter(line => line.includes('我的锦鲤') && !line.trim().startsWith('//'));
  assert.equal(oldLines.length, 0, 'app.js 用户可见路径不得残留「我的锦鲤」');
});

test('1.3.3 安卓端底栏文案：两字「锦鲤」，不再有 androidHost 旧文案恢复逻辑', () => {
  assert.ok(!app.includes('我的锦鲤'), 'app.js 不再出现旧称「我的锦鲤」');
  assert.ok(!/if\(androidHost\)\{const fishDockLabel/.test(app), '已移除 Android 底栏旧文案兜底恢复逻辑');
  assert.ok(html.includes('<button class="dock-button" data-panel="fish"><span data-icon="fish"></span><span>锦鲤</span></button>'), 'Dock 锦鲤按钮两字「锦鲤」');
});

test('1.3.8 文案同步文档：features/README 当前说明用「锦鲤」', () => {
  assert.ok(!features.includes('我的锦鲤'), 'docs/features.md 功能说明应统一为「锦鲤」');
  assert.ok(!readme.includes('我的锦鲤'), 'README.md 功能说明应统一为「锦鲤」');
  assert.ok(features.includes('锦鲤面板') || features.includes('「锦鲤」'), 'features 仍保留锦鲤面板说明');
});