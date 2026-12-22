# 半亩方塘 v1.3.10 更新说明

> 版本号 **1.3.10**（Windows FileVersion **1.3.10.0**）；缓存令牌 `?v=137` → `?v=138`，`index.html` 与 `sw.js` 同步。
> Android 保持 **1.3.5（versionCode 23，包名 `panda.skypond.app`）**，应用显示名保持「半亩方塘」，本版未改动 Android 端。

## 一、本版更新

### 1. 浏览器/网页标签页标题改为「半亩方塘·云影天光」
- 主页面 `<title>` 更新为精确文本 **`半亩方塘·云影天光`**（中间点前后无空格），并同步 `og:title`、新增 `twitter:title`、`application-name` 与页面描述，清除旧长标题「半亩方塘 · 一方池塘，片刻闲心」及旧标语残留。
- Web App Manifest（`manifest.json`）的 `name` 与 `short_name` 均同步为 **`半亩方塘·云影天光`**；`project.json` 的 Web/Wallpaper Engine 标题同步；关于页顶部标语同步为新标题。
- Windows 窗口标题保持「半亩方塘 v1.3.10」（壁纸窗口「半亩方塘 v1.3.10 Wallpaper」），Android 应用显示名保持「半亩方塘」，均不受本次网页标题改动影响。

### 2. 版本与缓存令牌
- Windows/Web：`1.3.9` → `1.3.10`（FileVersion / manifestVersion `1.3.10.0`）。
- 静态资源缓存令牌：`?v=137` → `?v=138`，Service Worker 缓存版本 `V = '138'`。

## 二、验证

- `node scripts/version.mjs check` 通过（根版本 1.3.10；Android 1.3.5/23；Windows 1.3.10.0）。
- 全量自动测试通过，并新增 1.3.10 标题统一与端名保护断言。