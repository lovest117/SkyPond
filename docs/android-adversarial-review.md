# SkyPond（半亩方塘）Android 端对抗性审查与整改报告（Android 1.3.3 / versionCode 21）

> 历史审查说明：本文对应 Android 1.3.3 / versionCode 21（旧包名 `com.skypond.koipond`）；自 Android 1.3.4 / versionCode 22 起发布包名统一为 `panda.skypond.app`，旧包名无法覆盖升级。


> 审查日期：2026-12-19（code18 取证 → 整改 → code19 复核 → code20 复核 → code21 最终包真机闭环）
> 审查对象：`D:\Apps\SkyPond-src` 工作树（审查时未 commit / 未 push / 未打 tag / 未 Release / 未传网盘；Windows 1.3.8 live、staging、正式图标与 v138 验收文件未改动）
> 真机：vivo V2309A（PD2309），Android 15 / SDK 35，物理 1260×2800，density 560，arm64-v8a（设备序列号已脱敏）；显示固件 `PD2309_A_15.1.21.3.W10.V000L1`（详见 `docs/mockups/v134-real-device/final-code21/device-info.txt`）
> 审查方式：源码静态读码 + 真机闭环取证（screencap 截图 + logcat 归档 + dumpsys 内存/电量/温度）+ 本地全量单测（`node --test tests/*.test.cjs`，224/224 通过）+ `node scripts/version.mjs check`（通过：Windows 1.3.8.0 不动，Android 1.3.3/21）
> 跨端约束：Win/网页更新不照搬到安卓；本轮改动只命中 `body.android` 或安卓模板分支，桌面/网页行为与既有测试保持不回归。
>
> **验收状态图例**
> - **真机已验**：code18/19 真机截图、CDP 量取与 logcat 已核对（证据路径见条目）。
> - **部分通过 / 存疑**：真机已测但留有观察项，或远程无法覆盖（如横屏）。
> - **未闭环**：需用户物理操作或发版前代办（见第五节）。

---

## 一、背景与上一版已取证现象

上一版 APK（1.3.3 / code 17，测试签名）已在真机全新安装并取证：三态循环（投喂→撩拨→落花→投喂）、投喂落食、落花原位触水、锦鲤面板两字标题与命名、无崩溃 logcat 均已真机确认。证据目录：`docs/mockups/v133-real-device/`。

本轮按整改令做「对抗性全量审查 → 集中整改 → 真机复验」。用户上报 4 条问题（设置页图标大小不一、沉浸模式生搬 Win 版且有 ESC、铭牌偏下、诗词无红印），另要求对交互、状态、设置回归、性能与可访问性做全量对抗排查。

## 二、问题清单与逐条修复 / 验收表

严重度：**P0** 阻断功能或崩溃；**P1** 明显观感/交互错误，必须本轮修；**P2** 低成本优化或观察项。

| 编号 | 级别 | 模块 | 现象（上一版真机/源码取证） | 根因定位 | 本轮修复 | 验收状态 |
| --- | --- | --- | --- | --- | --- | --- |
| A1 | P1 | 沉浸模式去桌面化 | 沉浸态右下角出现「退出沉浸 **Esc**」桌面胶囊；安卓设置模板底部仍写「空格…H…Esc…」快捷键文案；`#fullscreen`「全屏观鱼」按钮仍出现在安卓设置页；`keydown` Escape/H 处理器全端共用 | `index.html:97` 退出按钮内 `<kbd>Esc</kbd>` 对安卓可见；`app.js:1283` keydown 未按 `androidHost` 早退；`app.js:1271` 安卓模板保留全屏按钮与 `dialog-footer` 快捷键文案；`app.js:1280` 全屏监听未按安卓隔离；`.zen-exit` 基类样式是 Win 台式胶囊 | ① `index.html:97` kbd 拆为独立类 `zen-esc`；② `app.js:1283` keydown 开头 `if(androidHost)return;`；③ `app.js:1271` 安卓模板移除 `#fullscreen` 按钮与快捷键 footer（四时 Open-Meteo 来源说明 footer 保留）；④ `app.js:1280` 全屏监听安卓早退；⑤ `style.css:228-231` 安卓退出胶囊避让安全区/手势条、48px 高、隐藏 kbd、兜底 `#fullscreen` 不显示；⑥ 补 `body.android .zen-exit[hidden]{display:none!important}` 兜底 | **真机已验（code19）**：沉浸态胶囊 `display:flex` 92×48，`kbd` `display:none`；点胶囊退出后 `hidden=true / display:none / rect 0×0`，Dock 边缘不再漏字（`21-zen-code19.png`、`20-home-code19.png`、`22-home-final.png`）；面板内无 Esc/空格/全屏观鱼/fullscreen 文案 |
| A2 | P1 | 诗词朱印 | 竖排诗句旁无朱印 | `.verse-seal{display:none}` 默认隐藏，恢复规则带 `body:not(.android)`，安卓拿不到；素材 `assets/seal.webp` 与 `index.html:73` 的 `<img>` 本就存在 | 新增 `style.css:226` `body.android .verse .verse-seal{display:block;…}`：复用原素材，28px、`object-fit:contain` 不裁切不变形，竖排诗列下方靠右落款 | **真机已验（code18/19）**：朱印 28×28px，复用 `assets/seal.webp`，不变形不裁切（`20-home-code19.png`、code18 `02-after-back.png`）；夜间对比见 `14-night.png` |
| A3 | P1 | 铭牌位置 | 品牌铭牌被窄屏媒体查询压到中上部偏下 | `@media(max-width:1000px)` 把 `.masthead{top:calc(172px + safe-top)}`，≤600px 压到 168px；未给安卓独立定位 | 新增 `style.css:221-224` `body.android .masthead` 回到顶部安全区下沿（`10px + --safe-top`），紧凑横排；不压时间卡、诗词、dock 热区 | **真机已验（code19/21）**：CDP 量取竖屏铭牌 `top=44 / height=81 / bottom=125`，位于顶部安全区下沿，不压时钟、诗词、Dock（`20-home-code19.png`）；横屏 code21 再验：铭牌居中于顶部安全区，诗词右侧、时钟与 Dock 不重叠（`final-code21/08-landscape-home.png`） |
| A4 | P1 | 设置页控件尺寸/对齐 | 源码可见次要按钮、互动胶囊、紧凑 dock 按钮、滑杆、select、锁屏缩略图等未统一最小高度与间距 | 基准 `.dock-button.compact`、`.interact-pill`、`.secondary`、`.ghost` 只设内边距，未给安卓统一 ≥48px 触控热区；`sound-ctl`/`setting-row` 间距未约束 | `style.css:235-238`：安卓紧凑 dock 按钮/互动胶囊/次要/ghost 按钮 `min-height:48px`；`body.android select{min-height:48px}`；`sound-ctl` 可换行、`setting-row` 间距 14px | **真机已验（code19，部分通过）**：4 个 select 实测 48×48px；setting-row 行高 72–134px；分组标题「声音」、滑杆、勾选框、脚注对齐一致，无错位/溢出/死链（`23-settings-top-code19.png`、`24-settings-bottom-code19.png`、`25-settings-sound-code19.png`）。**观察项（P2）**：原生勾选框视觉 17×17px、滑杆滑轨 16px 高，热区由 72px 行级容器承担；未按控件自身尺寸做到 48dp 自洽，留作后续优化 |
| A5 | P1 | 旧文案/桌面残留清零 | 上一版安卓侧可见 ESC、快捷键文案、全屏观鱼入口；需确认无「惊扰/驱赶/撒花瓣/我的锦鲤/Windows 提示」残留 | 见 A1；旧词守卫测试覆盖 | 安卓模板与 keydown/全屏路径已隔离；`v139-android-interact.test.cjs` 旧词与「观鱼」守卫保留；模板残留扫描（Esc/空格/全屏观鱼/fullscreen/dialog-footer 不得出现在安卓设置模板） | **真机已验（code19）**：CDP 扫 body 与 `#panel-content` 全文，惊扰/驱赶/撒花瓣/我的锦鲤/Esc/ESC/空格/全屏观鱼/fullscreen 全部 `false`；诗句数组内「观鱼」为豁免项 |
| A6 | P1 | 持久化重启保持（疑点） | 上一版内存态与重启后态不符 | `setInteract`→`persist()` 写顶层 `interact`，`sanitizeSave` 保留，加载 `normalizeInteract(saved.interact)`，链路源码正确；疑似双 WebView `__pondSync` 时序竞态 | 源码链路本轮未改；真机复现：切态 → 杀进程 → 重启 → CDP 读存档与当前态 | **真机已验（code18/19，闭环）**：杀进程重启后互动方式保持为最后所选（code18 `13-home-after-relaunch.png`；code19 装包后 `state().interact=落花`，重启仍为落花）；存档键 `skypond-v1`，`interact` 写顶层；后台/恢复不丢状态 |
| A7 | P1 | toast 与铭牌遮挡（横屏） | code20 目检：横屏 `26-landscape-skill-pet.png`、`27-landscape-skill-petal.png` 顶部 toast「互动方式：撩拨…/落花…」被 `.masthead` 压住只露左右两截；竖屏未复现 | 横屏 CSS 宽度 800>600，不命中 `@media(max-width:600px){#toast{top:206px}}`，落到默认 `#toast{top:30px}`；而 `body.android .masthead` 占 top=10..91 CSS（物理约 35..319），二者重叠 | 安卓段新增 `body.android #toast{top:calc(100px + var(--safe-top,0px));z-index:6}`（横屏落到铭牌下方、仍在 Dock 上方）；`@media(max-width:600px){body.android #toast{top:calc(206px + var(--safe-top,0px))}}`（竖屏保留 206px）；v139 测试加 toast 避让铭牌、竖屏 206px 两条断言 | **真机已验（code21，横/竖屏均验，闭环）**：横屏 `13-landscape-skill-toast.png` toast「互动方式：落花 · 点水落下一捧花瓣」完整露出、位于铭牌下方不被压；竖屏 `06-portrait-toast.png` toast 在 206px 位置不遮铭牌 |
| A10 | P2 | 设置次要按钮换行 | code20 目检：`02-settings-top.png` 中 `#next-verse`「换一句」被压成「换一 / 句」两行；窄列内 `.secondary` 基类无 `white-space:nowrap` | 安卓段 `body.android .setting-row .secondary{white-space:nowrap;flex-shrink:0}`；「换一句」「调整位置」等次要按钮竖/横屏单行、不挤压左列文案，热区 ≥48dp 由既有 A4 上行规则承担；v139 测试加 nowrap 断言 | **真机已验（code21）**：竖屏 `02-settings-top.png`「换一句」单行、`03-settings-mid.png`「调整位置」单行；横屏 `09-landscape-settings-top.png`、`10-landscape-settings-sound.png` 次要按钮单行 |
| A8 | P2 | logcat 良性告警 | code18 时段 logcat 有 4 行 `FORTIFY: pthread_mutex_lock called on a destroyed mutex`，未见崩溃关联 | 来源未定位；无 FATAL/AndroidRuntime/TypeError/ReferenceError/Uncaught | 本轮不改；复验 logcat 归档，复现且伴随卡顿再定位 | **部分通过 / 观察项**：code19 时段 logcat（`logcat-02-code19.txt`）0 匹配崩溃/JS 错误/FORTIFY；code18 时段 4 行 FORTIFY 根因未定位，未见崩溃或卡顿关联，继续观察 |
| A9 | P2 | 调试开关 | `PondWeb.java:48` 曾为真机复验临时打开 `WebView.setWebContentsDebuggingEnabled(true)`（CDP 查 DOM/尺寸/存档） | 测试包独立 keystore，不上架；发版前必须关闭 | code20 构建前已整段移除该 `setWebContentsDebuggingEnabled(true)` 与 TODO 注释；全仓 grep 确认无其他调试开关残留 | **真机已验（code20）**：最终包 `/proc/net/unix` 无 `webview_devtools` socket、9222 无转发 target；源码 grep 0 匹配 `DebuggingEnabled/TODO/setWebContents`（`perf-device.txt`） |
| P1 | P1 | 设置页 select 文案截断 | code19 竖屏 `25-settings-sound`、横屏 `31-landscape-settings-top` 中 `#water-type`「溪流潺潺」第 4 字被原生下拉箭头裁掉；实测宽 88 CSS px、12px 字号、padding 10/12px，四字+padding+箭头放不下 | `style.css` 安卓整改块 `.sound-ctl select{width:88px}` 宽度不足；`sound-ctl` 可换行、不挤压滑杆 | 安卓块新增 `body.android .sound-ctl select{min-width:112px;width:auto;padding:10px 10px;white-space:nowrap}`；保证「溪流潺潺/叠水瀑声/山泉叮咚/池水轻漾/竹筒惊鹿/关闭」完整显示、不溢出、不压其他控件 | **真机已验（code20）**：竖屏 `03-settings-mid.png`、下拉 `04-settings-water-select-open.png`（六个选项全显）；横屏 `23-landscape-settings-sound.png`；select 完整不截断 |
| P2 | P1 | 设置面板重开不回顶 | `dialog#panel` 是滚动容器；关闭后重开保留 `scrollTop≈902`，停在「水声」中段，顶部第一行被粘性标题裁掉（code19 横屏复现） | `openPanel` 未在重新打开时重置滚动；closed dialog 为 `display:none`，直接赋值 `scrollTop` 会被丢弃 | `app.js` `openPanel`：`showModal` 之后用 `requestAnimationFrame` + `setTimeout(80ms)` 各兜底一次回顶；close 事件另加独立监听器重置 `dialog` 与 `#panel-content` 的 `scrollTop`（原有 close 清理监听器原文保留，兼容既有断言） | **真机已验（code20）**：竖屏关闭再打开回顶部 `07-settings-reopen-top.png`；横屏 `24-landscape-settings-reopen-top.png`；v139 测试新增回顶兜底与调试开关移除守卫 |

## 三、全量对抗审查维度与结论

### 3.1 视觉一致性
- **铭牌 / 安全区 / 窗口比例**：A3 已改安卓顶部定位；真机复核不压 Dock、不压时钟、不压诗词。
- **诗词与朱印**：A2 恢复原印章素材；不重画、不变形、不裁切；竖屏落款 28px；横屏与窄屏在复验时一并核对。
- **图标/按钮/分隔线/字号/对齐**：A4 统一热区与间距；分组标题（`h3` 声音）、开关、滑杆、脚注在真机截图中逐行核对。
- **两字标题**：投喂 / 撩拨 / 落花 / 锦鲤 两字文案与图标同源（`app.js:222-229` `androidInteractView`），锦鲤面板标题两字「锦鲤」，无「我的锦鲤」残留（上一版真机截图 `08-dock-koi-panel.png` 已验）。
- **昼夜主题**：安卓夜间时间卡配色既有规则保留；朱印夜间对比度随复验确认。

### 3.2 沉浸模式彻底去桌面化
- 清除 ESC / kbd / 键盘快捷键文案与 Win 式胶囊基类漏出（A1）。
- 退出方式改为手机触控：极淡半透明胶囊，右下贴安全区，48dp 触控，不常驻抢画面；不复制 Win 层（右上信息卡本就由 `body.android .weather-float{display:none!important}` 隐藏）。
- 沉浸态安卓保留：时间卡、诗词、朱印、淡退出入口；`.ui` 整体 inert 由既有 `setZen` 逻辑控制，复验退出入口可点、不被 inert 拦截。
- 安全区 / 刘海 / 手势条 / 横竖屏：退出按钮用 `--safe-right/--safe-bottom`；横竖屏复验不遮挡。

### 3.3 交互与状态回归
- **三态循环与触感**：投喂→撩拨→落花→投喂循环、图标/三点/提示语/aria 三点同步、原生桥 `haptic()`（`PondWeb.java` KEYBOARD_TAP，API 3 起兼容）；上一版真机截图 03/04/05 已验。
- **落花原位触水**：触点原位花瓣组 + 淡涟漪（截图 09/10）；安卓落花预算 3–4 片、活跃上限 16（满额回收最旧整组后继续生成新花瓣）、水纹上限 18、生命周期 4.6–7.2s（`scene.js` `androidBudget` 分支，桌面预算未动）。
- **撩拨生态 / 捞月**：`scene.moonHit` 仅在 `night && moonOn` 命中，白天与星夜无月不触发；撩拨复用 `moonHit`。真机复验：夜·有月点月/月影触发捞月；白天点月位不触发；切回白天/四时后瞬态（捞月/涟漪/落花）清理干净。
- **边界状态**：触摸坐标 / 横竖屏旋转 / 系统字体放大 / 窄屏 / 快速连点 / 后台恢复 / 切昼夜四时，复验无残留、无卡死、无报错；`setTextZoom(100)` 防止系统字号撑破 dock（既有保留）。
- **旧文案清零**：见 A5。

### 3.4 设置与既有功能回归
- **声音区保留**：总音量、水声、天气环境音、禅意音乐、白噪声、互动水声（`app.js:1271` 安卓模板 + 1279 事件接线）本轮未删；测试断言 `volume/water-type/music/noise-type/data-sound="sfx"` 保留。
- **存档兼容**：存档键 `skypond-v1`（旧键 `bichi-pond-v1/xitan-pond-v1/bitan-pond-v1` 兜底）；旧 `watch` 迁移为 `disturb`，非法值回落 `feed`；`interact` 写顶层，跨窗口同步走 `applyExternalSave`。
- **无桌面 Dock/悬停逻辑混入**：`.android .dock-action{display:none!important}` 既有规则保留；H/Esc、桌面声音浮层、诗词位置下拉等桌面分支均 `androidHost` 隔离。
- **图标派生一致**：三态图标 `feed/ripple/petal` 来自同一 `ICONS` 表；面板标题两字；无死链/空白/无效按钮。

### 3.5 性能与可访问性
- **性能**：安卓降载预算已在上一版落地（花瓣/并发/水纹/生命周期/好奇半径）；真机复验帧率、响应、发热、内存与后台暂停表现。
- **触控热区**：A4 统一 ≥48dp（基准 1dp≈1px）。
- **无障碍**：按钮 aria-label / aria-pressed / aria-checked 随 `syncInteractUI` 同步；对比度与系统字体放大复验；logcat 无崩溃/报错归档。

## 四、测试与版本

- 本地全量：`node --test tests/*.test.cjs` → **224/224 通过**（含安卓对抗整改断言：铭牌定位、朱印恢复、退出去 kbd、hidden 兜底守卫、热区 ≥48px、模板残留扫描、select 宽度/换行、面板回顶兜底、toast 避让铭牌、次要按钮 nowrap、调试开关移除守卫）。
- 版本校验：`node scripts/version.mjs check` → `✓ 版本号一致：1.3.8（Android 1.3.3/21，Windows 1.3.8.0）`。
- 版本：Windows 1.3.8.0 不动；Android `versionName 1.3.3`、`versionCode 20 → 21`（同名保留，code 递增）。
- 构建：vm Linux 工具链 `ANDROID_BUILD=/home/user/build/skypond-sdk`（JDK 11、build-tools 34.0.0、android-34）；测试 keystore 独立签名，未发布。

## 五、真机验收结果、未解决项与存疑项

### 5.1 已闭环（code21 最终包真机复验）

| 复验项 | 真机结果 | 证据 |
| --- | --- | --- |
| 版本显示 | 安装后 `versionName=1.3.3 / versionCode=21`，`com.skypond.koipond`，MainActivity 可用；dumpsys 核对一致；`pm path` pull 后 SHA-256 与本地 APK 一致 | `device-info.txt`、`01-portrait-home.png` |
| 设置页顶/底/声音区（竖屏） | 分组标题、开关、滑杆、select、脚注对齐；声音区完整（水声/天气环境音/禅意音乐/白噪声/互动水声）；「换一句」「调整位置」单行；无错位/溢出/死链 | `02-settings-top.png`、`03-settings-mid.png`、`04-settings-bottom.png` |
| 面板重开回顶（竖屏） | 竖屏关闭再打开回到顶部，第一行不被粘性标题裁掉 | `05-settings-reopen-top.png` |
| toast 不遮铭牌（竖屏，A7） | toast 在 206px 位置，完整可读、不被铭牌压住 | `06-portrait-toast.png` |
| 沉浸模式（竖屏） | 无 Esc/kbd/键盘提示；退出胶囊右下贴安全区、可点；退出后 Dock 恢复；不遮挡安全区/手势条 | `07-zen-portrait.png` |
| 朱印 / 铭牌 | 朱印 28×28 复用 `assets/seal.webp` 不变形不裁切；铭牌在顶部安全区下沿，不压时钟/诗词/Dock | `01-portrait-home.png` |
| 横屏首页 | ROTATION_90，WebView 2800×1260；铭牌居中、诗词右侧、时钟 Dock 不与诗词重叠；朱印可见；退出胶囊隐藏 | `08-landscape-home.png` |
| 横屏设置 | 顶部/声音区/底部 select「溪流潺潺」完整不截断；次要按钮单行；重开回顶部；追加真实滚到底截图确认「导出 10 秒循环视频 / 锦鲤和投喂记录会自动保存在此设备」完整可见 | `09-landscape-settings-top.png`、`10-landscape-settings-sound.png`、`11-landscape-settings-bottom.png`、`11b-landscape-settings-true-bottom.png`、`12-landscape-settings-reopen-top.png` |
| 横屏 toast 避让铭牌（A7） | skill 切换 toast「互动方式：落花 · 点水落下一捧花瓣」完整露出，位于铭牌下方、不被 `.masthead` 压住，仍在 Dock 上方 | `13-landscape-skill-toast.png` |
| 星夜无月点月位不触发（存疑项闭环） | 夜·四相选「星夜」后无月盘；点上中月位无捞月涟漪/提示，只走普通水面反馈；源码守卫 `moonOn = moonPhase!=='none'` | `15-night-none-pond.png`、`16-night-none-moon-tap.png` |
| 重启保持（A6） | 杀进程重启后互动方式保持最后所选；后台/恢复不丢；存档键 `skypond-v1` | `perf-device.txt` |
| 性能 / logcat | TOTAL PSS 314,634 KB（约 307MB）；电量 70%，电池温度 29.4°C，CPU/GPU/NPU/SOC 38.4°C、SKIN 31.0°C，未见过热；logcat 0 匹配应用侧 FATAL/AndroidRuntime/TypeError/ReferenceError/Uncaught；9 行 FORTIFY 均出自 `screencap` 进程 | `perf-device.txt`、`logcat-final-code21.txt` |
| 横竖屏还原 | 回竖屏 ROTATION_0，布局恢复无残留/错位；`accelerometer_rotation=1`、`user_rotation=0`、`font_scale=1.0`，设备留竖屏 App 内 | `17-portrait-final-restored.png`、`perf-device.txt` |
| 旧文案扫描 | 源码静态扫描：app.js/index.html 无 惊扰/驱赶/撒花瓣/我的锦鲤；index.html 仅 meta description 含「观鱼」SEO 文案；诗句数组内「观鱼」为古典诗词豁免项；安卓模板无 Esc/空格/全屏观鱼/fullscreen footer | 源码 grep 记录 |
| 调试开关（A9） | 最终包无 WebView 远程调试：源码无 `setWebContentsDebuggingEnabled`，真机无 devtools socket，9222 无 target | `perf-device.txt` |

### 5.2 未解决 / 存疑项

1. **勾选框/滑杆热区（P2 观察项）**：原生勾选框视觉 17×17px、滑轨 16px 高，热区由 72px 行级容器承担；控件自身未做到 48dp 自洽。不阻断本轮，留作后续优化。
2. **FORTIFY mutex 告警（观察项）**：code18 时段 4 行；code21 时段 9 行 `FORTIFY: pthread_mutex_lock called on a destroyed mutex` 均出自 `screencap -p` 截屏命令进程（`Cmdline: screencap`），非应用进程，截图仍正常落盘；根因未定位，未见应用崩溃/卡顿关联，继续观察。
3. 本轮未做：git 提交/推送/打 tag/Release、网盘上传；Windows 1.3.8 live/staging、正式图标、v138 验收文件未触碰。

## 六、证据与产物路径

- 上一版真机证据（对照保留）：`docs/mockups/v133-real-device/`。
- 本轮 code18/19 真机证据（对照保留，勿改）：`docs/mockups/v134-real-device/`（`logcat-01-full.txt`、`logcat-02-code19.txt`、`device-info.txt`、`_cdp.mjs` 及 26 张 code18/19 截图）。
- **最终包 code21 真机证据目录**：`docs/mockups/v134-real-device/final-code21/`
  - 设备信息：`device-info.txt`；性能/电量/温度/调试开关取证：`perf-device.txt`；最终 logcat：`logcat-final-code21.txt`
  - 竖屏：`01-portrait-home.png`、`02-settings-top.png`、`03-settings-mid.png`、`04-settings-bottom.png`、`05-settings-reopen-top.png`、`06-portrait-toast.png`、`07-zen-portrait.png`
  - 横屏：`08-landscape-home.png`、`09-landscape-settings-top.png`、`10-landscape-settings-sound.png`、`11-landscape-settings-bottom.png`、`11b-landscape-settings-true-bottom.png`（复验人追加滚动到真正底部）、`12-landscape-settings-reopen-top.png`、`13-landscape-skill-toast.png`
  - 星夜无月：`15-night-none-pond.png`、`16-night-none-moon-tap.png`（编号 14 为作废误标图，已删除）；还原竖屏：`17-portrait-final-restored.png`（复验人追加）。
- 本轮源码改动（工作树，未提交）：`style.css`（toast 避让铭牌规则、次要按钮 nowrap）、`version.json`、`tests/interact.test.cjs`、`tests/visual-verse-settings.test.cjs`、`tests/v139-android-interact.test.cjs`；此前 code20 改动 `app.js`（面板回顶兜底）、`PondWeb.java`（调试开关移除）保留。
- **最终 APK（code21）**：`SkyPond-1.3.3-Android.apk`，versionName 1.3.3 / versionCode 21；APK 本体 SHA-256 `37BE03B5689219670BBEDE59E0CE97FAE78988AE368AEA1196DE4FB39694B589`，4,909,970 字节；测试签名证书 SHA-256 `D2:72:C1:35:5D:C1:37:B5:45:49:55:F3:79:3C:D5:55:4B:56:E4:A1:07:87:78:F7:4A:E0:28:50:01:E0:5B:46`；本机 `%TEMP%\skypond-v134-code21.apk`，vm `~/work/skypond-v134/apk-1.3.3-code21.apk`。
- 旧档（已被 code21 取代，仅留记录）：code20 APK SHA-256 `F1BDBD0DE1941EA13351C2F78562BAD2BD49B701AF8441F20923D028F5DCDED4`；code19 `779E043B4F6037379142F89DC06A2C94BF99EB39044C283C94EC71DAE21A04FF`；code18 `03F2652381C899BB20818C49389F4A45B1F649AAF627D90C69346DA2372EA261`。
