// 1.3.2：全套图标替换（定稿「红白鱼+金黄鱼」大版）——PWA 三档 / 安卓 mipmap 五档 + 自适应背景 / Windows ICO / 站点 favicon。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');

function pngInfo(file) {
  const buf = fs.readFileSync(file);
  assert.equal(buf.slice(0, 8).toString('hex'), '89504e470d0a1a0a', file + ' 不是 PNG');
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20), colorType: buf[25], bytes: buf.length };
}

test('PWA/站点图标：app-icon 1024/512/192 为方图且保留透明圆角', () => {
  for (const [name, size] of [['app-icon.png', 1024], ['app-icon-512.png', 512], ['app-icon-192.png', 192]]) {
    const info = pngInfo(path.join(root, 'assets', name));
    assert.equal(info.w, size, name + ' 宽应为 ' + size);
    assert.equal(info.h, size, name + ' 高应为 ' + size);
    assert.equal(info.colorType, 6, name + ' 应为 RGBA（透明圆角）');
  }
});

test('安卓 mipmap 五档 + drawable-nodpi/icon_bg 432 + adaptive-icon 结构不变', () => {
  for (const [d, size] of [['mdpi', 48], ['hdpi', 72], ['xhdpi', 96], ['xxhdpi', 144], ['xxxhdpi', 192]]) {
    const info = pngInfo(path.join(root, 'android', 'res', 'mipmap-' + d, 'icon.png'));
    assert.equal(info.w, size, 'mipmap-' + d + ' 宽');
    assert.equal(info.h, size, 'mipmap-' + d + ' 高');
    assert.equal(info.colorType, 6, 'mipmap-' + d + ' 应为 RGBA');
  }
  const bg = pngInfo(path.join(root, 'android', 'res', 'drawable-nodpi', 'icon_bg.png'));
  assert.equal(bg.w, 432); assert.equal(bg.h, 432); assert.equal(bg.colorType, 6);
  const xml = fs.readFileSync(path.join(root, 'android', 'res', 'mipmap-anydpi-v26', 'icon.xml'), 'utf8');
  assert.ok(xml.includes('<adaptive-icon'), 'adaptive-icon 节点缺失');
  assert.ok(xml.includes('android:drawable="@drawable/icon_bg"'), '背景仍指向 icon_bg');
  assert.ok(xml.includes('android:drawable="@android:color/transparent"'), '前景仍为透明');
});

test('Windows AppIcon.ico：10 档 PNG-in-ICO（16…256）', () => {
  const buf = fs.readFileSync(path.join(root, 'native', 'windows', 'AppIcon.ico'));
  const reserved = buf.readUInt16LE(0), type = buf.readUInt16LE(2), count = buf.readUInt16LE(4);
  assert.equal(reserved, 0); assert.equal(type, 1);
  assert.equal(count, 10, 'IRO 应含 10 档尺寸');
  const sizes = [];
  for (let i = 0; i < count; i++) {
    const off = 6 + 16 * i;
    const w = buf[off] || 256, h = buf[off + 1] || 256;
    assert.equal(w, h);
    const bytes = buf.readUInt32LE(off + 8), dataOff = buf.readUInt32LE(off + 12);
    assert.equal(buf.slice(dataOff, dataOff + 4).toString('hex'), '89504e47', 'ICO 条目应为 PNG 数据');
    sizes.push(w);
  }
  assert.deepEqual(sizes, [16, 20, 24, 32, 40, 48, 64, 96, 128, 256]);
});

test('favicon.svg 已换成新图标（内嵌 PNG），不再是旧锦鲤剪影', () => {
  const svg = fs.readFileSync(path.join(root, 'assets', 'favicon.svg'), 'utf8');
  assert.ok(svg.startsWith('<svg'), '应为 svg');
  assert.ok(svg.includes('data:image/png;base64,'), 'favicon 应内嵌由新 icon 派生的 PNG');
  assert.ok(!svg.includes('M14 34Q30 7 49 24'), '旧锦鲤剪影 path 应已移除');
  assert.ok(!svg.includes('<path'), '不应再有手绘 path');
});
