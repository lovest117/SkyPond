> 历史说明：本文对应 Android 1.3.3 / versionCode 21，当时包名为 `com.skypond.koipond`。自 Android 1.3.4 / versionCode 22 起发布包名统一为 `panda.skypond.app`，旧包名不再作为新发布包名，无法覆盖升级（数据不自动迁移）。

# 半亩方塘 Android 1.3.3（versionCode 21）更新说明

> 范围：Android 端 **1.3.3（versionCode 21）**，随 v1.3.8 Release 一并分发；Windows / 网页 1.3.8 行为与文件不变。本包使用独立测试签名（CI 每次随机生成，覆盖旧签名安装包前需先卸载旧版），最新安装包已同步上传网盘。
> 审查报告：`docs/android-adversarial-review.md`。
> 真机复验：vivo V2309A（Android 15），code18 取证 → 整改 → code19 复核 → code20 最终包 → **code21 最终包闭环**，证据目录 `docs/mockups/v134-real-device/final-code21/`。

## 本轮整改（对抗性审查后集中修复）

### 1. 沉浸模式去除桌面化残留
- 退出沉浸按钮不再显示 `<kbd>Esc</kbd>` 字样；安卓不注册 H/Esc 键盘快捷键。
- 设置页移除「全屏观鱼」桌面入口与底部「空格 / H / Esc」快捷键提示。
- 退出入口改为手机触控胶囊：右下贴安全区、48dp 高、半透明淡显，不常驻抢画面。

### 2. 恢复诗词朱印
- 复用原素材 `assets/seal.webp`（不重画、不变形、不裁切），竖排诗列下方落款；竖屏 28px，保留朱印居中/落款气质。

### 3. 品牌铭牌归位
- 安卓铭牌从窄屏媒体查询压出的 172/168px 偏下位置回到顶部安全区下沿，紧凑横排；不压时间卡、诗词与 Dock。

### 4. 设置页控件与触控热区统一
- 紧凑 Dock 按钮、互动胶囊、次要按钮 / ghost 按钮、select 统一最小高度 48px；滑杆与 select 间距约束；分组标题、开关、脚注对齐一致（code19 真机定量复核通过；勾选框/滑杆自身热区留作 P2 观察项）。

### 5. code19/code20 真机复验后补修
- **水声下拉文案截断（P1，code20）**：`#water-type`「溪流潺潺」等四字选项此前被原生箭头裁掉；安卓块为 `.sound-ctl select` 留出 `min-width:112px`、`width:auto`、`white-space:nowrap`，`sound-ctl` 可换行不挤压滑杆；竖屏/横屏六选项均完整显示、不溢出、不压其他控件。
- **设置面板重开不回顶（P2，code20）**：关闭后重开此前保留 `scrollTop≈902`，停在水声中段裁掉首行；`openPanel` 在 `showModal` 后用 rAF + 80ms 兜底回顶，close 事件重置面板与内容滚动位置；竖屏/横屏重开均回到顶部。

### 6. code21 目检复核后补修（本轮最终包）
- **横屏 toast 被铭牌遮挡（P1，A7 闭环补验）**：横屏 CSS 宽度 800>600，不命中 `@media(max-width:600px){#toast{top:206px}}`，落到默认 `#toast{top:30px}`，被 `.masthead`（top=10..91 CSS）压住只露左右两截。安卓段新增专用规则：横屏 `body.android #toast{top:calc(100px + var(--safe-top,0px));z-index:6}` 落到铭牌下方、仍在 Dock 上方；窄屏 `@media(max-width:600px){body.android #toast{top:calc(206px + var(--safe-top,0px))}}` 保留竖屏 206px 位置。
- **设置页次要按钮换行（P2）**：`#next-verse`「换一句」在窄列被压成「换一 / 句」两行；安卓段 `body.android .setting-row .secondary{white-space:nowrap;flex-shrink:0}`，「换一句」「调整位置」等次要按钮竖/横屏均单行、不挤压左列文案，热区 ≥48dp 由既有上行规则承担。
- **星夜（moonPhase=none）点月位不触发（存疑项闭环）**：真机复现夜·四相选「星夜」后点月位（上中区域），无月盘、无捞月涟漪/提示；源码守卫 `moonOn = moonPhase!=='none'`、`moonHit` 仅在 `night && moonOn` 命中。

### 7. 回归与兼容
- 三态互动（投喂 / 撩拨 / 落花）循环、图标、提示语、触感、存档字段保持；旧 `watch` 迁移为撩拨，非法值回落投喂。
- 声音区（总音量 / 水声 / 天气环境音 / 禅意音乐 / 白噪声 / 互动水声）与锁屏、录屏区块接线保留。
- 源码静态守卫：安卓设置模板不出现 Esc / 空格 / 全屏观鱼 / fullscreen / dialog-footer；旧词「惊扰 / 驱赶 / 撒花瓣 / 我的锦鲤」清零。

## 验证结果（code21 最终包真机闭环）

- 本地全量单测 `node --test tests/*.test.cjs`：**224/224 通过**（含 code21 toast 避让铭牌、竖屏 206px、次要按钮 nowrap 三条新 CSS 断言）。
- `node scripts/version.mjs check`：Windows 1.3.8.0 不动；Android 1.3.3 / versionCode 21。
- **真机已通过（竖屏 + 横屏）**：
  - 版本显示 1.3.3 / versionCode 21，dumpsys 核对一致；`pm path` pull 后 SHA-256 与本地 APK 一致；最终包无 WebView 远程调试（无 devtools socket、9222 无 target）。
  - 设置页顶/底/声音区控件对齐；水声 select 四字选项完整不截断（竖屏/横屏）；面板关闭重开回到顶部；「换一句」「调整位置」次要按钮竖/横屏单行；无错位/溢出/死链。
  - 横屏 skill 切换 toast「互动方式：落花 · 点水落下一捧花瓣」完整露出，位于铭牌下方、不被 `.masthead` 压住；竖屏 toast 在 206px 位置不遮铭牌。
  - 沉浸退出无 Esc/kbd；胶囊在安全区可点；退出后 Dock 恢复；竖/横屏均不遮挡手势条。
  - 朱印原素材 28×28 不变形不裁切；铭牌顶部归位不压时钟/诗词/Dock。
  - 三态循环（投喂/撩拨/落花）名/图标/aria/提示一致；杀进程重启与横竖屏轮换后保持互动方式。
  - 投喂落食、撩拨涟漪、落花原位触水三关键帧；夜间满月捞月；**白天/星夜无月点月位不触发（真机补图闭环）**；四时轮回瞬态清理。
  - logcat 0 匹配应用侧 FATAL/AndroidRuntime/TypeError/ReferenceError/Uncaught；仅 4 组 `Cmdline: screencap` 原生 SIGABRT（FORTIFY 销毁互斥锁 9 行，非应用进程，截图仍正常落盘）。
  - 性能：TOTAL PSS 314,634 KB（约 307MB），电量 70%，电池温度 29.4°C，CPU/GPU/NPU/SOC 38.4°C、SKIN 31.0°C，未见过热。
  - 旧文案扫描：无 惊扰/驱赶/撒花瓣/我的锦鲤/Esc/ESC/空格/全屏观鱼/fullscreen 残留。
- **未闭环 / 存疑**：
  - 勾选框/滑杆自身热区为 P2 观察项，热区由行级容器承担。
  - FORTIFY 销毁互斥锁本轮 9 行（4 组，5 条 libc + 4 条 Abort message）均出自 `screencap` 截屏命令进程（非应用），根因仍未定位，未见应用崩溃/卡顿关联，继续观察。
- 详细逐项结果与证据文件名：`docs/android-adversarial-review.md` 第五节。

## 最终包产物
- APK：`SkyPond-1.3.3-Android.apk`，4,909,970 字节；SHA-256 `37BE03B5689219670BBEDE59E0CE97FAE78988AE368AEA1196DE4FB39694B589`；独立测试签名（证书 SHA-256 `D2:72:C1:35:5D:C1:37:B5:45:49:55:F3:79:3C:D5:55:4B:56:E4:A1:07:87:78:F7:4A:E0:28:50:01:E0:5B:46`）。
- 本机 `%TEMP%\skypond-v134-code21.apk`；vm `~/work/skypond-v134/apk-1.3.3-code21.apk`。
- WebView 远程调试开关已从 `PondWeb.java` 整段移除；无其他调试开关残留。
- 旧档（已被 code21 取代，仅留记录）：code20 APK SHA-256 `F1BDBD0DE1941EA13351C2F78562BAD2BD49B701AF8441F20923D028F5DCDED4`。
