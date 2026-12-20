#!/usr/bin/env node
// 版本号的唯一来源是仓库根目录的 version.json。
// 构建脚本从这里读（node scripts/version.mjs android.versionCode 等），
// `node scripts/version.mjs check` 校验各处副本没有漂移，CI 会跑这一条。
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFile(join(root, p), 'utf8');
const version = JSON.parse(await read('version.json'));

const pick = (path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), version);

if (process.argv[2] === 'check') {
  const failures = [];
  const expect = (label, actual, wanted) => {
    if (actual !== wanted) failures.push(`${label}: 期望 ${wanted}，实际 ${actual}`);
  };

  const pkg = JSON.parse(await read('package.json'));
  expect('package.json version', pkg.version, version.version);

  const csproj = await read('native/windows/SkyPond.csproj');
  const csprojVersion = (csproj.match(/<Version>([^<]+)<\/Version>/) || [])[1];
  expect('csproj <Version>', csprojVersion, version.version);

  const manifest = await read('native/windows/app.manifest');
  const manifestVersion = (manifest.match(/<assemblyIdentity version="([^"]+)"/) || [])[1];
  expect('app.manifest assemblyIdentity', manifestVersion, version.windows.manifestVersion);

  // 缓存令牌：index.html 所有静态资源 ?v= 必须存在、唯一，并与 sw.js 的 V 一致（避免发版后旧缓存混用）。
  const html = await read('index.html');
  const tokens = [...html.matchAll(/\?v=([0-9]+)/g)].map(m => m[1]);
  const sw = await read('sw.js');
  const swV = (sw.match(/const V = '([^']+)'/) || [])[1];
  if (!tokens.length) failures.push('index.html: 未找到静态资源缓存令牌 ?v=');
  const unique = [...new Set(tokens)];
  if (unique.length > 1) failures.push(`index.html: 缓存令牌不统一：${unique.join(', ')}`);
  if (!swV) failures.push('sw.js: 未找到 const V');
  if (unique.length === 1 && swV) expect('index.html ?v 与 sw.js V', unique[0], swV);

  // Android 包名以 version.json 的 android.package 为准，同步校验 Manifest、Java 包声明、壁纸设置入口与构建脚本。
  const androidPkg = version.android.package;
  if (!androidPkg) failures.push('version.json: 缺少 android.package');
  if (androidPkg === 'com.skypond.koipond' || androidPkg === 'com.skypond.app') {
    failures.push(`android.package: 不得使用旧/暂定包名 ${androidPkg}`);
  }
  if (androidPkg) {
    const pkgPath = androidPkg.replace(/\./g, '/');
    const androidManifest = await read('android/AndroidManifest.xml');
    const manifestPkg = (androidManifest.match(/<manifest[^>]*\bpackage="([^"]+)"/) || [])[1];
    expect('AndroidManifest package', manifestPkg, androidPkg);

    const wallpaperXml = await read('android/res/xml/wallpaper.xml');
    if (!wallpaperXml.includes(`${androidPkg}.MainActivity`)) {
      failures.push(`wallpaper.xml settingsActivity: 期望 ${androidPkg}.MainActivity`);
    }

    const javaDir = `android/java/${pkgPath}`;
    let javaFiles = [];
    try { javaFiles = (await readdir(join(root, javaDir))).filter(f => f.endsWith('.java')); } catch {}
    if (!javaFiles.length) failures.push(`${javaDir}: 未找到 Java 源文件`);
    for (const f of javaFiles) {
      const src = await read(`${javaDir}/${f}`);
      if (!src.includes(`package ${androidPkg};`)) failures.push(`${javaDir}/${f}: package 声明应为 ${androidPkg}`);
      if (/com\.skypond\.(koipond|app)/.test(src)) failures.push(`${javaDir}/${f}: 残留旧/暂定包名`);
    }
    const buildScript = await read('scripts/build-android-linux.sh');
    if (!buildScript.includes(`java/${pkgPath}/*.java`)) {
      failures.push(`scripts/build-android-linux.sh: javac 应编译 java/${pkgPath}/*.java`);
    }
    if (/com\.skypond\.(koipond|app)/.test(buildScript + androidManifest + wallpaperXml)) {
      failures.push('Android 配置/构建脚本残留旧或暂定包名');
    }
  }

  if (failures.length) {
    console.error('✗ 版本号不一致，以 version.json 为准：');
    for (const f of failures) console.error('  · ' + f);
    process.exit(1);
  }
  console.log(`✓ 版本号一致：${version.version}（Android ${version.android.versionName}/${version.android.versionCode} · ${version.android.package}，Windows ${version.windows.fileVersion}）`);
  process.exit(0);
}

const key = process.argv[2] || 'version';
const value = pick(key);
if (value === undefined) {
  console.error(`✗ version.json 没有字段 ${key}`);
  process.exit(1);
}
console.log(value);
