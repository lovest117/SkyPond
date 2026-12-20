// v140 图标（红鲤左上微移版）：正式应用并覆盖 PWA / 安卓 mipmap 五档+自适应背景 / Windows ICO / favicon。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const root = path.join(__dirname, '..');

function sha256(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').toUpperCase();
}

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

test('v140 正式图标：母版与各端派生哈希一致（红鲤左上微移版已正式应用）', () => {
  const expected = {
    'assets/app-icon.png': 'E763A0B036E514A4EBCA7A5B2081DB37F68124F0F6E4F2C0BA2FCF72D51B0965',
    'assets/app-icon-512.png': 'E45181F77AF4A7593325A7C8AEED76A8E162E22620FA2F8B84B1A29E6F76087D',
    'assets/app-icon-192.png': '670C35BB9A1DC0144F2FFACE89C8B200D14957BB07CAB96181470E8B5F4D26C0',
    'assets/favicon.svg': 'B8FEE22C6D408C1A6DF92CDAA359F50B3A998422E7AF6BFBA8EFF6B36D0F1EF0',
    'native/windows/AppIcon.ico': '265095C4D8491AF05DF11AED6F92356894000E9F67640D7B4C1154AD18F4A45F',
    'android/res/drawable-nodpi/icon_bg.png': '4F05B08B2971BFDD94083D0DECAA971114AAAB3DF991370CD693800FA8A3AC11',
    'android/res/mipmap-mdpi/icon.png': '77C93E2DFEDB19B0570EDA01E0B1C0B40D1EC70D92C015A635CA8A2A47BC4FB2',
    'android/res/mipmap-hdpi/icon.png': 'EF3A97A55B1D273096B0B21252D4D47959195FABA59C6AD222A625D91CE06915',
    'android/res/mipmap-xhdpi/icon.png': '75D431E3BBA9ADEE1C4ED12AFBE167AC7204F0CF97C5186945990AD17353B6E8',
    'android/res/mipmap-xxhdpi/icon.png': '3144C40BEB1505100D72E9D6501D9D879F0ABF56653F5D5DF7658135D33EF367',
    'android/res/mipmap-xxxhdpi/icon.png': 'B639473E97078DB112231E1C9904DF715F89467EBA9246C653A87C3323C6E52F',
  };
  for (const [file, hash] of Object.entries(expected)) {
    assert.equal(sha256(path.join(root, file)), hash, file + ' 应为 v140 正式派生');
  }
});

test('favicon.svg 已换成新图标（内嵌 PNG），不再是旧锦鲤剪影', () => {
  const svg = fs.readFileSync(path.join(root, 'assets', 'favicon.svg'), 'utf8');
  assert.ok(svg.startsWith('<svg'), '应为 svg');
  assert.ok(svg.includes('data:image/png;base64,'), 'favicon 应内嵌由新 icon 派生的 PNG');
  assert.ok(!svg.includes('M14 34Q30 7 49 24'), '旧锦鲤剪影 path 应已移除');
  assert.ok(!svg.includes('<path'), '不应再有手绘 path');
});

test('Android 包名锁定 panda.skypond.app：Manifest、Java package、壁纸入口与构建脚本一致', () => {
  const pkg = 'panda.skypond.app';
  const v = JSON.parse(fs.readFileSync(path.join(root, 'version.json'), 'utf8'));
  assert.equal(v.android.package, pkg);
  const manifest = fs.readFileSync(path.join(root, 'android', 'AndroidManifest.xml'), 'utf8');
  assert.ok(manifest.includes(`package="${pkg}"`), 'Manifest package 应为新包名');
  assert.ok(!manifest.includes('com.skypond.koipond') && !manifest.includes('com.skypond.app'), '不得残留旧/暂定包名');
  const wallpaper = fs.readFileSync(path.join(root, 'android', 'res', 'xml', 'wallpaper.xml'), 'utf8');
  assert.ok(wallpaper.includes(`android:settingsActivity="${pkg}.MainActivity"`), 'wallpaper settingsActivity 应指向新包名');
  const javaDir = path.join(root, 'android', 'java', ...pkg.split('.'));
  const javaFiles = fs.readdirSync(javaDir).filter(f => f.endsWith('.java'));
  assert.ok(javaFiles.length >= 6, '应包含 6 个 Java 源文件');
  for (const f of javaFiles) {
    assert.ok(fs.readFileSync(path.join(javaDir, f), 'utf8').includes(`package ${pkg};`), f + ' package 行');
  }
  const build = fs.readFileSync(path.join(root, 'scripts', 'build-android-linux.sh'), 'utf8');
  assert.ok(build.includes(`java/${pkg.replace(/\./g, '/')}/*.java`), 'javac 应编译新包目录');
  assert.ok(!build.includes('com.skypond.koipond') && !build.includes('com.skypond.app'), '构建脚本不得残留旧/暂定包名');
});
