# SkyPond 长期维护手册

> 面向维护者（含 AI 助手）。流程基线：v1.3.0（2026-12-02）。流程或通道变化时同步更新本文。

## 1. 项目坐标

- 源码仓库：`D:\Apps\SkyPond-src`（Windows 机器 DESKTOP-7）；远端 `https://github.com/lovest117/SkyPond`；主分支 `main`；整包版本 tag `v<X.Y.Z>`；Android 单端发布 tag `v<根版本>-android.<android.versionName>`（如 `v1.3.9-android.1.3.5`，Windows/Web 保持根版本不变）。
- 本地运行位：`D:\Apps\SkyPond`，只放官方 CI 包，双击 exe 启动，无启动 bat。
- Web 版：skypond.pages.dev，`pages.yml` 随 main 推送自动部署。
- CI 三件套：`ci.yml`（测试 + 版本校验）、`release.yml`（`v*` tag 推送触发发版）、`pages.yml`。
- 文档分工：README 只做宣传与安装页；完整功能清单 `docs/features.md`；开发细节 `docs/development.md`；每版 `docs/release-notes-<ver>.md`；配图 `docs/screenshots/*-v<ver去点>.jpg`，换版整套改名，不保留旧版本号残留。

## 2. 版本号

- 唯一来源 `version.json`：`version`、`android.versionName/versionCode/package`、`windows.fileVersion/manifestVersion`。
- 副本三处：`package.json` 的 version、`native/windows/SkyPond.csproj` 的 `<Version>`、`native/windows/app.manifest` 的 assemblyIdentity version。
- Android 包名自 1.3.4 起为 **`panda.skypond.app`**；`version.json` 的 `android.package` 为单一真源，`version.mjs check` 校验 `AndroidManifest.xml`、`android/java/panda/skypond/app/*.java` 包声明、`android/res/xml/wallpaper.xml` 的 `settingsActivity` 与 `scripts/build-android-linux.sh` 的 javac 路径，并拒绝旧包名 `com.skypond.koipond` / 暂定包名 `com.skypond.app`。旧包名仅作历史记录保留在旧 release notes 中（须标注新包名），不能作为新发布包名。
- 改完必跑 `node scripts/version.mjs check`；`release.yml` 也会校验 tag 与 version.json 一致。
- Android `versionCode` 每版递增 1（1.3.0 为 14；1.3.4 为 22；1.3.5 为 23）。
- **仅网页静态内容更新（不动 Windows/Android 版本）**：不改 `version.json` 根版本与三处副本、不打 tag、不触发 Release；只递增 `index.html` 与 `sw.js` 的缓存令牌并推送 `main`，由 `pages.yml` 部署 Cloudflare Pages。`ci.yml` 仍会按现有版本构建未发布 artifacts，但不会产生新的 Release 资产。

## 3. 发版流程清单

1. 功能合入 main；更新 version.json 与三处副本；`version.mjs check` 通过。
2. 测试全绿：`node --test tests/*.test.cjs`（Windows 上必须显式展开文件列表，目录形式 `node --test tests/` 会失败）。
3. 更新 `docs/release-notes-<ver>.md`；如有画面变化，重截 `docs/screenshots/` 整套并按新版本改名。
4. 提交推送 main；打 tag `v<ver>` 推送 → `release.yml` 自动产出 4 资产：`SkyPond-<ver>-Windows.zip`、`-Android.apk`、`-Web.zip`、`SHA256SUMS.txt`。仅 Android 单端发版时，根版本与 Windows/Web 不动，使用 `v<根版本>-android.<android.versionName>` tag；CI 同样产出 Windows/Web 根版本包 + 新 Android 包，发布说明取 `docs/release-notes-<android.versionName>-android.md`。
5. 下载资产，SHA256 与 `SHA256SUMS.txt` 逐一比对。
6. 本地替换：结束旧进程 → 用官方包替换 `D:\Apps\SkyPond` → 启动验证（用户既定偏好）。
7. 百度网盘分发（§4）。
8. 夸克网盘分发（§4）。
9. 向用户交付 Release 链接与网盘链接。

## 4. 分发通道

两盘都是**文件夹级"活"分享**：往文件夹里更新内容，既有永久链接自动包含新文件，无需重建分享、无需重发链接。同文件夹的历史旧分享也会同步更新，不要随意取消。

- **Android 包名变更提醒（1.3.4 起）**：自 1.3.4 / versionCode 22 起包名统一为 `panda.skypond.app`，上一版旧包名 `com.skypond.koipond` 无法覆盖升级（数据不自动迁移）；网盘/README/FAQ/下载页说明须同步新包名，旧包名 APK 从网盘清理。发布包只保留最新三端资产与 SHA256SUMS，不再保留旧版本文件夹/旧 APK。

- **百度**：文件夹 `/Business/SkyPond · 半亩方塘 · 桌面锦鲤互动壁纸`，每版建 `v<ver>` 子文件夹上传 4 资产。
  - 分享：`https://pan.baidu.com/netdisk/share?surl=DOfmjcewhvjKwjuHr2o23A`，提取码 `skpd`，永久。
  - 走百度网盘连接器 `file_upload_by_url`：GitHub release 链接是 302，须先解析出 `release-assets.githubusercontent.com` 直链再传；直链中的空格编码为 `%20`；逐个上传（并发会失败）。
  - `make_dir` / `file_move` / `file_rename` 的路径传原始中文，不做 URL 编码（编码串会被当成字面文件夹名）。
- **夸克**：文件夹 `/藏品/半亩方塘锦鲤互动壁纸`，**平铺**上传 4 资产，不建版本子目录（沿用既有结构）。
  - 分享：`https://pan.quark.cn/s/0e20f5f8738e`，提取码 `PY9u`，永久。
  - 夸克网页端不支持自定义提取码（创建时只有需要/不需要，管理页只有复制/取消/查看）；如要统一 skpd 需在夸克 App 重分享时自定义。
  - 无连接器：云主机浏览器登录 pan.quark.cn 后用页面上传控件传文件；登录态失效时请用户重新扫码。

## 5. 环境与工具坑

- 执行环境每轮对话可能重置回云主机（vm）；动 Windows 文件 / git 前先切换到 DESKTOP-7。PowerShell 只在 Windows 可用，Bash 只在 vm 可用。
- vm 出口调 `api.github.com` 被 403 限流：GitHub API 查询走 Windows；Release 资产下载不受影响。
- 百度连接器：`file_upload_by_url` 对 302 原链或含未编码空格的直链报 errno 1003；分享浏览需先 `file_sharelink_verify` 换 spwd（同一分享可复用）。
- 浏览器自动化（bu）：节点 ref 跨调用失效，find 与 act 必须同一次调用内完成；SPA 导航后等渲染再 find；部分文本节点 hover 报 offscreen，改截图定位 + `click_xy`。
- GitHub Contributors 面板有缓存延迟（stats 接口 202 重算 → 200）；历史重写后以 API 提交作者列表为准，面板强刷后才更新。

## 6. 约定与红线

- git 提交身份 `lovest117 <170262520@qq.com>`；协作者 moli-xia 的署名必须保留。
- README 保留诗意头部（朱熹《观书有感》起句）与宣传口吻；功能与开发细节一律进 docs，不回灌 README。
- `pond.png` / `app-icon.png` 母版保留在仓库。
- 网盘写操作（建文件夹 / 上传 / 分享）遵循连接器规范：写前确认目标与冲突行为；未经用户明确指示不删除、不移动用户既有文件。
- 发版完成后同步更新本手册与用户偏好中的通道信息。