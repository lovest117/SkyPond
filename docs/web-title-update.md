# 网页标题更新说明（半亩方塘·云影天光）

> 本次为**仅网页静态站**更新，不改 Windows / Android 版本与发布包。
> Windows 保持 **1.3.9**（FileVersion **1.3.9.0**）；Android 保持 **1.3.5（versionCode 23，包名 `panda.skypond.app`）**。

## 更新内容

- 浏览器/网页标签页标题改为精确文本 **`半亩方塘·云影天光`**（中间点前后无空格）。
- 同步 `og:title`、`twitter:title`、`application-name`、页面描述、Web App Manifest（`name` / `short_name`）、`project.json` 标题与关于页顶部标语，清除旧长标题「半亩方塘 · 一方池塘，片刻闲心」及旧标语残留。
- 静态资源缓存令牌 `?v=137` → `?v=138`，Service Worker 缓存版本 `V = '138'`，让旧缓存自动失效。
- Windows 窗口标题保持「半亩方塘 v1.3.9」/「半亩方塘 v1.3.9 Wallpaper」，Android 应用显示名保持「半亩方塘」。

## 部署方式

- 仅推送 `main`，由 `pages.yml` 自动部署到 Cloudflare Pages（`https://skypond.pages.dev`）。
- 不递增 `version.json` 根版本、不打发布 tag、不触发 GitHub Release、不构建或上传 Windows/Android 发布包。