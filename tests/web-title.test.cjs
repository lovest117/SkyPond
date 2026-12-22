const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');

test('网页标题统一为「半亩方塘·云影天光」，旧长标题无残留', () => {
  const html = read('index.html');
  const manifest = JSON.parse(read('manifest.json'));
  const project = JSON.parse(read('project.json'));
  assert.ok(html.includes('<title>半亩方塘·云影天光</title>'), '<title> 使用精确新标题');
  assert.ok(html.includes('<meta property="og:title" content="半亩方塘·云影天光" />'), 'og:title 使用精确新标题');
  assert.ok(html.includes('<meta name="twitter:title" content="半亩方塘·云影天光" />'), 'twitter:title 使用精确新标题');
  assert.ok(html.includes('<meta name="application-name" content="半亩方塘·云影天光" />'), 'web application-name 使用新标题');
  assert.equal(manifest.name, '半亩方塘·云影天光', 'PWA 名称使用新标题');
  assert.equal(manifest.short_name, '半亩方塘·云影天光', 'PWA 短名同步为新标题');
  assert.equal(project.title, '半亩方塘·云影天光', 'Web/Wallpaper Engine 项目标题同步');
  assert.ok(read('about/index.html').includes('<h1>半亩方塘·云影天光</h1>'), '关于页标题同步');
  for (const file of ['index.html', 'manifest.json', 'project.json', 'about/index.html']) {
    assert.ok(!read(file).includes('一方池塘，片刻闲'), `${file} 不应残留旧长标题`);
    assert.ok(!read(file).includes('片刻闲心'), `${file} 不应残留旧标语`);
  }
  assert.ok(!html.includes('<title>半亩方塘 · '), '标题中间点前后不留空格');
});

test('网页标题更新不改变 Windows 1.3.9 / Android 1.3.5 桌面版本与名称', () => {
  const v = JSON.parse(read('version.json'));
  assert.equal(v.version, '1.3.9', '根版本保持 1.3.9');
  assert.equal(v.windows.fileVersion, '1.3.9.0', 'Windows FileVersion 保持 1.3.9.0');
  assert.equal(v.windows.manifestVersion, '1.3.9.0', 'Windows manifestVersion 保持 1.3.9.0');
  assert.equal(v.android.versionName, '1.3.5', 'Android 版本保持 1.3.5');
  assert.equal(v.android.versionCode, 23, 'Android versionCode 保持 23');
  const info = read('native/windows/AppInfo.cs');
  assert.ok(info.includes('"半亩方塘 v" + version'), 'Windows 窗口标题仍为「半亩方塘 vX.Y.Z」');
  const win = read('native/windows/PondWindows.cs');
  assert.ok(win.includes('Text = AppInfo.Title + " Wallpaper"') && win.includes('Text = AppInfo.Title'), '壁纸窗口仍带版本号与 Wallpaper');
  const strings = read('android/res/values/strings.xml');
  assert.ok(strings.includes('<string name="app_name">半亩方塘</string>'), 'Android 应用显示名仍为「半亩方塘」');
});