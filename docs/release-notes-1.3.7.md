# 半亩方塘 v1.3.7 更新说明

> 版本号 **1.3.7**（Windows FileVersion **1.3.7.0**）；Android 保持 **1.3.2 / versionCode 16**，本版未改动任何 Android 分支、布局、资源与既有互动。
> 缓存令牌 `?v=134` → `?v=135`，`sw.js` `V='135'`；网页 `<title>` 仍保持「半亩方塘 · 一方池塘，片刻闲心」。

## 本版修复与调整

### 1. 技能名统一为「撩拨」，提示去掉旧前缀（仅 Windows / 网页）
- 桌面端原「惊扰」技能正式更名为 **「撩拨」**（与「投喂」对仗，温润且能覆盖鱼、荷叶、乌龟、螃蟹、飞虫与水中捞月的生态互动）；桌面按钮、提示、无障碍标签与测试描述不再出现「惊扰」或「驱赶」。Android 文案与逻辑不动。
- 撩拨提示条只保留 **「轻点水面，惊起一池生灵」**，已去掉「惊扰模式 ·」前缀与多余分隔空格，位置仍在 Dock 上方。
- 撒花瓣被选中时提示条为「轻点水面，撒下一捧花瓣」；投喂仍为「轻点水面，投下一点欢喜」。

### 2. 投喂 ↔ 撩拨合并为单按钮切换
- Dock 原分开的投喂 / 生态技能合并为一个切换按钮，点击在 **投喂 ↔ 撩拨** 间切换；默认仍为投喂。
- 切换时文字与图标同步变化：投喂沿用原鱼食小碗线性图标；撩拨使用 **两个同心涟漪圆圈** 的简洁线性图标，昼夜清晰、无 emoji。
- 按钮宽度固定（`.dock-skill` 最小宽度约束），切换文字不抖动；`aria-label` / `title` 同步说明当前技能与点击切换目标，`aria-pressed` 同步选中态，原生 `<button>` 可键盘操作。
- 「撒花瓣」保留为独立技能按钮，与切换按钮并排紧凑排布；同一时间只高亮当前技能。撒花瓣选中时点切换按钮会恢复按钮所记录的投喂或撩拨模式；再点一次撒花瓣按钮会退出撒花瓣并回到之前的投喂 / 撩拨模式。

### 3. 修复“切到生态技能后桌面仍投喂”的根因
- **根因**：Windows 桌面壁纸点击通过 `window.pondTap(x, y)` 进入，旧实现无论桌面选了哪个技能都只执行 `pondTapAction(interact, food.length, androidHost)`，并在投喂分支强行 `feedMode = true; feedAt(x,y)`；因此桌面切换只改按钮高亮，壁纸点击仍被重置回投喂。
- **修复**：桌面 / 网页的 `window.pondTap` 与交互窗口画布点击统一进入 `feedAt(x,y)`，按当前技能分流到 `投喂` / `撩拨` / `撒花瓣`；安卓仍保持原有 `pondTapAction` 投喂 / 观鱼分支不变。所有切换（投喂→撩拨、投喂→撒花瓣、撩拨→投喂、撒花瓣→撩拨等）桌面立即生效，点击池塘执行当前技能，不再残留投喂。

### 4. 撒花瓣改为按点击位置触发
- 选中「撒花瓣」后，在池塘任意目标位置点击，才从该点击点上方撒下约 3–6 片淡粉 / 瓷白花瓣，并落在点击点附近（局部小范围散布）。
- 落水时产生局部小涟漪，附近鱼短暂轻靠近；连续点击不同位置时各组花瓣保持各自落点、姿态自然；总数上限 24 片，停留约 6–10 秒后淡出回收。不再点击一次按钮就在固定位置自动撒。
- 不产生数值 / 积分 / 库存 / 常驻计数，不弹提示、不出文字气泡。

### 5. 水中捞月并入「撩拨」，移除独立按钮
- 互动模式中不再有「水中捞月 / 捞月」独立按钮，也不占任何按钮位；日 / 夜按钮布局同步整理。
- 仅当 **夜间且场景有月亮** 时（`night && moonOn`，即月相不是星夜 / 无月模式），选中「撩拨」后点击月亮可视化位置 / 水面月影的宽容范围（以实际渲染的月影坐标 `moonAt` 为中心，约 104×scale，最小 64px）触发「水中捞月」：月影被多圈涟漪与细碎银光揉碎，约 5.6 秒后慢慢复原。
- 白天与星夜 / 无月模式（场景不渲染月亮时）点击同一位置绝不触发捞月，只走普通撩拨 / 涟漪兜底；星夜也不再绘制月亮或月影柔光。
- 切换昼夜、四时（时段/底图）、天气或星夜后，捞月与一次性花瓣 / 涟漪瞬态状态立即干净重置。

### 6. 保留的 v1.3.6 界面修正
- 设置页顶部引导句原文「将这半亩方塘，变成你独有的天光云影。」保留；桌面 / 网页设置页无「全屏观鱼」按钮，Android 保留。
- 标题栏 / 托盘版本号动态读取 exe 版本，本版显示 **半亩方塘 v1.3.7**；网页标签仍保持原诗意标题。
- 时间卡左栏固定居中、等宽数字与墨迹垂直校正保持。

## 测试与验证
- `node --test tests/*.test.cjs`：**200 项通过，0 失败**。
  - 新增 `tests/v137-interactions.test.cjs` 5 项：单按钮投喂↔撩拨 / 独立撒花瓣 / 无独立捞月按钮 / 无旧词；技能切换状态机全分支与两圈图标；`feedAt` / `window.pondTap` 实际点击分支（不再残留投喂）；捞月仅夜间有月触发与宽容范围、白天与星夜不触发、切换状态重置；撒花瓣按点击坐标落点、鱼靠近、上限与回收。
  - 更新 `tests/v136-interactions.test.cjs`、`tests/interact.test.cjs`、`tests/visual-verse-settings.test.cjs`、`tests/clock-position.test.cjs`。
- `node scripts/version.mjs check`：`✓ 版本号一致：1.3.7（Android 1.3.2/16，Windows 1.3.7.0）`。
- 真实 Chrome 页面（1920×1080，同源 HTTP + CDP，`?v=135`）逐项点击并记录状态到 `docs/mockups/_capture-v137-log.json`，复现脚本 `docs/mockups/_capture-v137.mjs`：
  - 投喂态 / 撩拨态：文字、图标、两圈涟漪 SVG、aria、高亮、提示语全部一致；`#moon-button` 不存在。
  - 切换与点击池塘：初始投喂点水产生鱼食（9 粒）；切撩拨后点水面记录 `hits`，鱼食不增；`window.pondTap` 壁纸入口在撩拨下同样不投喂；切回投喂恢复投喂；撒花瓣按 `(1040,430)` 落点新增 5 片且不投喂；撒花瓣→投喂/撩拨恢复、撒花瓣再点取消均生效。
  - 捞月：有月夜间点月影 `hits=['moon']`、`moonScoop` 起 7 圈计划、1.12s 时 5 圈已荡开、复原后 `active=false`；白天与星夜同点 `moonScoop=false` 且无 moon 命中。
  - 撒花瓣：两次点击 `(520,400)` 与 `(1180,560)` 分别撒 3 片与 3 片，落水 6/6，落点分别聚在两处附近。
- 截图（`docs/mockups/`）：
  - 互动布局：`interaction-layout-day-v137.png`、`interaction-layout-day-disturb-v137.png`、`interaction-layout-night-feed-v137.png`、`interaction-layout-night-v137.png`
  - 切换按钮两态（含图标/文字/提示）：`toggle-feed-day-v137.png`、`toggle-disturb-day-v137.png`、`toggle-feed-night-v137.png`、`toggle-disturb-night-v137.png`
  - 投喂切撩拨后点池塘：`feed-to-disturb-click-v137.png`
  - 撒花瓣不同坐标：`petals-two-clicks-mid-v137.png`、`petals-two-clicks-landed-v137.png`
  - 夜间有月捞月：`moon-before-night-v137.png`、`moon-shatter-night-v137.png`、`moon-restored-night-v137.png`
  - 白天不触发捞月：`moon-day-no-trigger-v137.png`；星夜无月不触发：`moon-star-night-no-trigger-v137.png`
- Windows 本地发布：`D:\Apps\SkyPond` 已替换为 1.3.7（旧 1.3.6 备份于 `D:\Apps\SkyPond-backup-1.3.6-20261219-152410`）；启动后进程 PID 8208 运行正常，`FileVersion=1.3.7.0`，`error.log` 记录「壁纸已挂载：屏幕 \\.\DISPLAY1，宿主 0x197992」；壁纸窗口标题为「半亩方塘 v1.3.7 Wallpaper」，托盘悬停/菜单名称为「半亩方塘 v1.3.7」；用户数据 `%LOCALAPPDATA%\SkyPond` 保留。
- 本版仅做本地验收，未 push 远端、未创建 GitHub Release、未上传网盘；图标候选继续未应用到正式资源。