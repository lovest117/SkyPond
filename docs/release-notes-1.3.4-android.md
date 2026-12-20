# 半亩方塘 Android 1.3.4（versionCode 22）更新说明

> 范围：Android 端 **1.3.4 / versionCode 22**，包名 **`panda.skypond.app`**；随 v1.3.9 Release 一并分发。Windows / 网页 1.3.9 见 `docs/release-notes-1.3.9.md`。
> 本包使用独立测试签名（CI 每次随机生成，覆盖旧签名安装包前需先卸载旧版），最新安装包已同步上传网盘。

## 一、本版更新

### 1. 三端统一采用 v140 红鲤图标
- 图标母版为已确认的 v140：红鲤在 v139 基础上向左上微移 (-30, -18) px，与黄鲤间距明显增大，红鲤头仍朝黄鲤尾、两鱼首尾相逐的太极回环关系与弧线保持；黄鲤、荷花荷叶、印章、背景、圆角不变。
- Android 资源更新：
  - `android/res/drawable-nodpi/icon_bg.png`：432×432 RGBA，作为 `<adaptive-icon>` 背景（`@drawable/icon_bg`）与系统壁纸缩略图；
  - `android/res/mipmap-mdpi/icon.png`（48）、`mipmap-hdpi/icon.png`（72）、`mipmap-xhdpi/icon.png`（96）、`mipmap-xxhdpi/icon.png`（144）、`mipmap-xxxhdpi/icon.png`（192）：五档启动器图标；
  - 全部由 v140 母版去透明边后等比缩放派生，不拉伸、不额外裁切；`mipmap-anydpi-v26/icon.xml` 保持 `background=@drawable/icon_bg`、`foreground=@android:color/transparent` 结构。
- 原 v1.3.8 时仓库中的 Android 图标资源已备份到 `assets/icon-backups/v1.3.8/`。

### 2. 包名变更：`panda.skypond.app`
- 旧包名 `com.skypond.koipond` 不再作为新发布包名，统一改为 **`panda.skypond.app`**。
- 同步范围：`AndroidManifest.xml` 的 `package`、Java 源码目录 `android/java/panda/skypond/app/` 与各文件 `package panda.skypond.app;`、`LoopRecordService.ACTION_BEGIN`（`panda.skypond.app.loop.BEGIN`）、`android/res/xml/wallpaper.xml` 的 `settingsActivity`（`panda.skypond.app.MainActivity`）、`scripts/build-android-linux.sh` 的 javac 源路径、`version.json` 的 `android.package`、`scripts/version.mjs` 校验、CI Release 工作流、单测路径/断言、README / FAQ / 下载页 / 开发文档 / 维护手册 / 网盘说明。
- 本仓库 Android 工程没有 Gradle（使用 aapt2/javac/d8/zipalign/apksigner 脚本构建）、没有 FileProvider/authority、没有混淆配置；按实际工程结构完成其余相关包名/组件入口同步。

### 3. 版本递进
- `versionName`：`1.3.3` → **`1.3.4`**；`versionCode`：`21` → **`22`**。
- 版本真源 `version.json` 同时提供 `android.package = panda.skypond.app`；`node scripts/version.mjs check` 会校验 Manifest、Java 包声明、壁纸设置入口和构建脚本一致，并拒绝旧/暂定包名残留。

### 4. 升级与安装说明（重要）
- 因为包名改变，`panda.skypond.app` 与旧 `com.skypond.koipond` 是**两个不同应用**，**旧版无法覆盖升级**。
- 请先检查旧测试包中需要保留的池塘数据（如可访问则备份），再卸载旧版，安装新版 APK；应用数据**不自动迁移**，新版按首次安装进入。
- 若为了验证而让新旧两包共存，桌面会同时出现两个图标；确认新包通过后应卸载旧 `com.skypond.koipond`，避免双图标。
- 正式 Release APK 使用 CI 独立测试签名（每次随机）；即使同为新包名，如签名不同也需先卸载旧包再安装。安装时允许「安装未知来源应用」，在系统壁纸里选择「半亩方塘」。

## 二、验证结果（最终包）

- 自动化：`node scripts/version.mjs check` 通过；`node --test tests/*.test.cjs` **226/226 通过**（含 v140 图标派生哈希与 Android 新包名结构断言）。
- 构建：Linux 工具链（aapt2 / javac / d8 / zipalign / apksigner，JDK 17、Build Tools 34、Platform 34）产出 `SkyPond-1.3.4-Android.apk`；`aapt dump badging` 核对 `package: name='panda.skypond.app' versionCode='22' versionName='1.3.4'`。
- Android 14 模拟器（LDPlayer，API 34，1080×1920）冒烟通过：
  - 安装后 `pm list packages` / `dumpsys package` 显示包名 `panda.skypond.app`、versionName 1.3.4 / versionCode 22；`MainActivity` 正常启动，启动器图标显示 v140 新图标（红鲤、黄鲤完整无裁切），应用名「半亩方塘」；
  - 竖屏/横屏切换、投喂/撩拨/落花三态、落花触水、设置面板与返回均正常；logcat 无应用侧 FATAL EXCEPTION / AndroidRuntime / JS Uncaught。
  - 证据截图/日志目录：`docs/mockups/v139-android-emulator/`（本地证据，不随发布包提交）。
- **真机验收阻塞**：当前电脑与云主机均未检测到已接入的 vivo V2309A（`adb devices` 无设备、Windows 无 vivo USB 设备），因此本轮**未能完成真机共存安装、旧包 `com.skypond.koipond` 数据检查/卸载与桌面双图标清理**；待设备接入后补验。请勿将模拟器冒烟视为真机验收。

## 三、最终包产物

- APK：`SkyPond-1.3.4-Android.apk`（版本 1.3.4 / versionCode 22 / `panda.skypond.app`，独立测试签名）。
- 最终 SHA-256 与文件大小见 Release 附件 `SHA256SUMS.txt` 及最终发布汇报。
- 旧包名 APK（`SkyPond-1.3.3-Android.apk`）从网盘旧版目录清理；本地临时调试包清理。