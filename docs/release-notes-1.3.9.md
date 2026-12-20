# 半亩方塘 v1.3.9 更新说明

> 版本号 **1.3.9**（Windows FileVersion **1.3.9.0**）；缓存令牌 `?v=136` → `?v=137`，`index.html` 与 `sw.js` 同步。
> 同 Release 附带 Android **1.3.4（versionCode 22，包名 `panda.skypond.app`）**，详见独立说明 `docs/release-notes-1.3.4-android.md`。
> 三端正式图标统一更新为已确认的 **v140 红鲤微移版**：红鲤在 v139 基础上再向左上微移 (-30, -18) px，与黄鲤间距明显增大；红鲤头仍朝黄鲤尾，两鱼保持首尾相逐的太极回环关系与弧线；黄鲤、荷花/荷叶、印章、背景、圆角均保持不变。正式母版 `assets/app-icon.png` SHA-256 `E763A0B036E514A4EBCA7A5B2081DB37F68124F0F6E4F2C0BA2FCF72D51B0965`。

## 一、本版更新

### 1. 三端统一换用 v140 红鲤图标
- **Windows / 网页 / PWA**：`assets/app-icon.png`（1024 RGBA）正式应用 v140 母版；`app-icon-512.png`、`app-icon-192.png`、`favicon.svg`、`native/windows/AppIcon.ico`（16/20/24/32/40/48/64/96/128/256 共 10 档 PNG-in-ICO）全部由新母版派生。
- **Android**：`android/res/drawable-nodpi/icon_bg.png`（432×432 RGBA，自适应图标背景/壁纸缩略图）与 `mipmap-{mdpi,hdpi,xhdpi,xxhdpi,xxxhdpi}/icon.png`（48/72/96/144/192 RGBA）全部由新母版去透明边后等比生成；沿用 `<adaptive-icon>` 的 background=`@drawable/icon_bg`、foreground 透明结构，不拉伸、不裁鱼。
- 原 v1.3.8 正式图标完整备份在 `assets/icon-backups/v1.3.8/`；候选/试稿仅保留在本地 `build/icon-candidate-koi-bend/`（不进入发布包、不提交）。

### 2. 版本号与缓存令牌
- Windows / 网页：`1.3.8` → `1.3.9`；`version.json`、`package.json`、`native/windows/SkyPond.csproj`、`native/windows/app.manifest` 同步；FileVersion / AssemblyVersion **1.3.9.0**。
- 网页静态资源缓存令牌统一 `?v=136` → `?v=137`（`index.html` 10 处），`sw.js` 的 `const V = '137'` 同步，避免旧缓存混用。
- Android：`1.3.3 / versionCode 21` → **`1.3.4 / versionCode 22`**；版本字段统一由 `version.json` 提供。

### 3. Android 包名变更（1.3.4 起）
- Android 包名由旧 `com.skypond.koipond` 统一改为 **`panda.skypond.app`**：`AndroidManifest.xml` 的 `package`、`android/java/panda/skypond/app/*.java` 包声明与源码目录、`LoopRecordService` action 字符串、`android/res/xml/wallpaper.xml` 的 `settingsActivity`、构建脚本 `scripts/build-android-linux.sh` 全部同步；`version.json` 新增 `android.package` 作为单一真源，`node scripts/version.mjs check` 同步校验。
- 本仓库工程没有 Gradle 文件、FileProvider 或混淆配置，按实际结构完成 Manifest / Java / 资源 / 构建脚本 / CI / 测试 / 文档的全量同步。
- **升级提示**：`panda.skypond.app` 与旧包名 `com.skypond.koipond` 是两个不同应用，**旧版无法覆盖升级**；请先检查/备份旧测试包中需要保留的数据，再卸载旧版安装新版；应用数据**不自动迁移**。新包与旧包共存时桌面会出现两个图标，确认新包可用后应卸载旧包。

### 4. 文档与测试
- 新增本说明与 `docs/release-notes-1.3.4-android.md`；README、`常见问题解决方案.md`、下载页、更新记录、`docs/development.md`、`docs/maintenance.md` 同步新包名、新版本与安装说明；历史 release notes / 审查报告保留旧包名记录并标注“自 1.3.4 起改为 `panda.skypond.app`”。
- 测试更新：版本与缓存令牌断言升至 `1.3.9 / 137 / Android 1.3.4 / 22`；新增 v140 图标派生哈希断言（母版 / 512 / 192 / favicon / Windows ICO / Android icon_bg 与 mipmap 五档）与 Android 新包名结构断言；所有读取 Android 源码的测试路径迁移到 `android/java/panda/skypond/app/`。

## 二、构建与验证

- `node scripts/version.mjs check`：通过（`1.3.9 / Android 1.3.4/22 · panda.skypond.app / Windows 1.3.9.0`，缓存令牌 137 一致）。
- `node --test tests/*.test.cjs`：全量通过（226/226）。
- Windows 发布包：`dist/SkyPond-1.3.9-Windows.zip`，`SkyPond.exe` FileVersion **1.3.9.0**（以实际 CI 资产为准）；本地 live `D:\Apps\SkyPond` 已用官方 CI 包替换并验证启动、壁纸挂载、标题/托盘版本与图标。
- Web 发布包：`dist/SkyPond-1.3.9-Web.zip`（含更新后的 `assets/app-icon*.png`、`favicon.svg`、`?v=137` 页面与 `sw.js`）。
- Android 最终 APK：`dist/SkyPond-1.3.4-Android.apk`，versionName 1.3.4 / versionCode 22，包名 **panda.skypond.app**，独立测试签名；已在 Android 14 模拟器完成安装、启动器新图标、竖横屏、投喂/撩拨/落花三态、落花触水、设置页与 logcat 无应用崩溃冒烟；**本轮 vivo 真机未接入（adb 无设备），真机共存/旧包数据检查与卸载待设备接入后补验**，详见 `docs/release-notes-1.3.4-android.md`。
- 最终资产 SHA-256 见 Release 附带的 `SHA256SUMS.txt`；百度网盘与夸克网盘同步更新最新包与校验和，并清理旧版本与旧包名 APK。

## 三、已知说明

- 图标改动不改变池塘场景、互动布局或存档字段；Windows/网页与 Android 仍按各自实际端分别发布。
- 16px favicon / 小图标受尺寸限制不可细辨鱼头朝向，48px 及以上可辨认红鲤头朝下、黄鲤头朝上。
- Android 包名变更属于一次性迁移，无法自动迁移旧包（`com.skypond.koipond`）本地数据。