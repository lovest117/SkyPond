# 半亩方塘 v1.3.8 更新说明

> 版本号 **1.3.8**（Windows FileVersion **1.3.8.0**）；缓存令牌 `?v=135` → `?v=136`，`sw.js` 同步。
> 同 Release 附带 Android **1.3.3（versionCode 21）**，安卓三合一互动与手机端适配见独立说明 `docs/release-notes-1.3.3-android.md`（不随本说明混记）。
> 本版完成本地验收与正式发布（commit / tag `v1.3.8` 触发 CI Release）；红鲤图标新候选只产出在 `build/icon-candidate-koi-bend/`，**未应用到正式资源、构建产物或 live**。

## 一、本版更新

### 1. 落花补足“花瓣落水瞬间”的层次（Windows / 网页 / 安卓共享场景）
- 花瓣不再只是“已经漂在水上”：每片花瓣在点击点附近先做**极短距离的俯视落下/渐显**（小范围散开、轻微旋转、略放大，影子由远及近收拢），不从屏幕顶部横飞或长距离下落，不改成礼花。
- 接触水面瞬间（`appear → impact → water` 三阶段）：
  - 每片花瓣在**各自落点**出现一圈**小而柔的椭圆水纹/水凹**（按水面透视 squash 约 0.64–0.70），触水初段带一抹很轻的高光/水珠感；
  - 花瓣轻微**下沉—回弹并颤动**一下，带贴水淡倒影与阴影，随后稳定贴水轻漂；
  - 小水纹只围绕各自落点局部扩散、短时（约 0.62–0.78s）消散；与点击水面的大涟漪完全分开，不再走触点 `scene.drop` 大涟漪，也不是大溅水/爆炸；
  - 贴水停留约 6–10 秒后，末段自然渐暗、略沉并淡出回收；总数上限 24、`petalRipples` 上限 36、`petalImpacts` 上限 48；切昼夜/四时/星夜或 `setLook` 时清空瞬态记录。
- 落水时刻/位置/水纹数记录在 `scene.petalImpacts` 与 `scene.lastPetalImpact`（`{t, x, y, ripples}`），用于验收日志与测试断言。

### 2. 「我的锦鲤」统一为「锦鲤」（Windows / 网页）
- 底栏按钮、面板标题、浮层与相关 aria/title 统一为两字 **「锦鲤」**；Android 保持既有文案（安卓独立更新另行处理）。

### 3. 落花技能跨窗口同步 & 原位呈现
- 互动窗口与桌面壁纸宿主窗口共享同一份存档与 `__pondSync` 广播：在互动窗口切换「落花」后，桌面壁纸窗口立即同步当前技能，并在壁纸自己的画布上按壁纸内点击坐标原位落花；两窗口各自渲染、互不替代。
- 落花在**桌面壁纸宿主窗口、互动窗口**均完整显示；重启应用后保持上次选中的「落花」技能（desktopSkill/toggle/按钮/提示同步）。
- 连续点击不同坐标：新一组落在新点击点附近，前一组保留在原位；每组 3–6 片；附近锦鲤轻靠近，不误投喂、不误撩拨。

### 4. 撩拨 / 落花 / 投喂交互保持与修正
- 桌面端单按钮在投喂 ↔ 撩拨间切换，落花为独立技能；落花态点击切换按钮恢复之前记录的投喂/撩拨，再点落花按钮退出。
- 撩拨（原“惊扰”更名后的生态撩拨）沿用位置感应与错时传播：鱼、荷叶、乌龟、螃蟹、蜻蜓/蝴蝶由触点向外依次响应并衰减；夜间有月时点月亮/月影才触发水中捞月，白天与星夜无月不触发。
- 投喂仅 Dock 上方提示、无重复提示遮挡；底部提示条按用户确认保持原样（有铭牌互动窗口内、不改、不自动淡出、不进沉浸）。

### 5. 设置与桌面细节
- 设置页保留引导句「将这半亩方塘，变成你独有的天光云影。」；桌面/网页无「全屏观鱼」按钮；时间卡、标题栏/托盘/窗口标题显示 v1.3.8；光标、椭圆涟漪、分层与缩放、DPI（125% / 4K DPR2）保持正常。
- 红鲤图标候选（本轮重做：红鲤头朝黄鲤、两鱼相向成环、黄鱼区域零改动）只出候选与预览，**不应用**。

## 二、测试与验证

### 自动化测试
- 本轮全量单测：`node --test tests/*.test.cjs`：**224 项通过 / 0 失败**（Windows 基线本轮新增落花触水层等测试共 216 项；安卓三合一/对抗整改专项测试为独立更新，见 `release-notes-1.3.3-android.md`）。
- 新增 `tests/v138-petal-landing.test.cjs` 2 项：四阶段与错时首片触水、落水时刻/位置/水纹数记录、`curious` 调用次数、小水纹 36 上限、贴水淡倒影/下沉/淡出源码断言、昼夜/四时清理；并更新 `v136-interactions`、`v137-interactions`、`v138-optics`、`v138-sync-petals` 等断言。
- `node scripts/version.mjs check`：`✓ 版本号一致：1.3.8（Android 1.3.3/21，Windows 1.3.8.0）`（Windows 1.3.8.0 未动；安卓 1.3.3/code 21 为独立最终包）。

### 真实 Windows 双 WebView2（互动窗口 + 桌面壁纸宿主窗口）实测
- 复现脚本：`docs/mockups/_capture-v138-native.mjs`；CDP 连接真实互动窗口与真实壁纸窗口（：9338）。
- `main`：**48/48 项通过**（`docs/mockups/_capture-v138-log.json`，`ok=true`、`errors=0`）；覆盖投喂、撩拨、落花两坐标原位、落花首片触水与小椭圆水纹、不误投喂/撩拨、互动窗口自身落花、跨窗口技能同步、昼夜四时切换清理、捞月条件、4K/DPI、设置/锦鲤面板/提示条等。
- `after-restart`：**3/3 项通过**（`docs/mockups/_capture-v138-restart-log.json`）；重启后两窗口保持落花技能，壁纸点击原位生成 4 片，全部触水并记录 4 条落水记录、0 次旧式落花大 drop、0 次误投喂、附近鱼轻靠近。
- `petal-stages`：**8/8 项通过**（`docs/mockups/_capture-v138-stages-log.json`）；落花四阶段关键帧与日志：
  - 点击基准点：CSS `(1270, 806)`（白天春季晴朗、桌面壁纸窗口，scale=1.12）。
  - 阶段 1「下落中」：`elapsed=235ms`，5 片全部 `appear`，`maxDist=53.6` CSS px，`fall` 0.16–0.62，尚未产生落水记录/水纹；截图 `docs/mockups/native-wall-v138-petal-stage1-falling.png`。
  - 阶段 2「首片触水」：`elapsed=714ms`，状态 `appear, impact, appear, impact`（2 片触水、2 片仍下落，错时），水纹 2 圈：`(1224.4,782.3) age .15 r1 13.6 squash .65`、`(1314.1,809.1) age .05 r1 13.9 squash .69`；落水记录 `t=684.59 (1224.4,782.3) ripples=1`、`t=684.69 (1314.1,809.1) ripples=2`；局部快速截图 `docs/mockups/native-wall-v138-petal-stage2-first-touch.png`（另 `_stage` 对照拼图 `native-wall-v138-petal-stages-contact.png`）。
  - 阶段 3「全部贴水漂」：`elapsed=1641ms`，4 片全部 `water`，4 条落水记录齐全（含时刻/位置/水纹数），`maxFromClick=51.3` CSS px；截图 `docs/mockups/native-wall-v138-petal-stage3-all-water.png`。
  - 阶段 4「淡出」：`elapsed=8152ms`，全部 `water`，存在进入淡出窗口的花瓣（如 `(1306.4,836.1) water=6.80 / life=7.51 remaining=0.71`），水纹已清 0；截图 `docs/mockups/native-wall-v138-petal-stage4-fading.png`；随后 `sprinkle` 与 `petalRipples` 自然回收为 0（`cleaned=true`）。
- 主流程日志关键数值：P1 首帧 6 片全部 `appear`；首片触水 `t=319.96, (887.8,794), ripples=1`，水纹 `squash=.65 r1=13.3`；P1 全部贴水时 `impacts=6`、旧式落花 drop `0`（普通生态 drop 348 次来自乌龟/鱼等，非落花）、`curious` 24 次；P2 新增 3 片、落水记录 3 条、旧式落花 drop 0；互动窗口自身落花：`feedCalls=0`、首片触水 `impacts=1, ripples=1`、4 片全部贴水；壁纸落花保持原位不被互动窗口点击替代。
- 其余实机截图（`docs/mockups/`）：`native-interactive-v138-petal-selected.png`、`native-interactive-v138-petal-touch.png`、`native-interactive-v138-petal-landed.png`、`native-wall-v138-petal-p1-first-touch.png`、`native-wall-v138-petal-p1-landed.png`、`native-wall-v138-petals-two-clicks.png`、`native-wall-v138-petals-two-clicks-landed.png`、`native-wall-v138-feed-click.png`、`native-wall-v138-disturb-click.png`、`native-wall-v138-moon-scoop-night.png`、`native-wall-v138-moon-day-no-trigger.png`、`native-wall-v138-moon-star-night-no-trigger.png`、`native-interactive-v138-settings-v138.png`、`native-interactive-v138-koi-panel.png`、`native-interactive-v138-4k-dpr2.png`、`native-wall-v138-petal-after-restart.png` 等。
- 图：四阶段对照拼图 `docs/mockups/native-wall-v138-petal-stages-contact.png`（阶段 2 为局部放大截图，以便看清短时小水纹）。

### 构建、替换与运行状态
- dotnet publish 产出 `build/windows/SkyPond/`（已清理 pdb/xml 与非 win runtimes）；`SkyPond.exe` FileVersion **1.3.8.0**；live `D:\Apps\SkyPond` 与 staging 的 `SkyPond.exe`、`web/scene.js` SHA256 一致（`scene.js` = `5494D7691667…BCE55F`，`SkyPond.exe` = `D44646B50388…4C094`）。
- live 启动验收（无调试参数重启）：PID **11100**，`Responding=True`；`%LOCALAPPDATA%\SkyPond\error.log` 记录「壁纸已挂载：屏幕 \\.\DISPLAY1，宿主 0x197992，区域 {X=0,Y=0,Width=2560,Height=1440}」；CDP 9338 已关闭（无调试端口残留）；live 无 pdb/xml 与启动 bat；托盘菜单标题显示「半亩方塘 v1.3.8」。
- 旧 1.3.7 备份：`D:\Apps\SkyPond-backup-1.3.7-20261219-155925`；用户数据 `%LOCALAPPDATA%\SkyPond` 保留。

### 图标候选（仅候选，不应用）
- 候选目录 `build/icon-candidate-koi-bend/`；母版 `app-icon-candidate.png` SHA256 `59DD19EDCD13A3C028D6A146DD413C85D0AD96536E990F2D800F46D6AFBA98DC`（1024×1024 RGBA）：红鲤尾左上、头右下朝黄鲤，两鱼相向成环；黄鱼硬禁区 `x680–870,y420–830` 像素差异最大值 **0**、Alpha 与母版逐像素一致、改动 bbox `x374–851 / y141–530`。
- 正式 `assets/app-icon.png` SHA256 `CED0BFB82C18555038BB5ACFB540785317C6628B24C272266244263B895F26F2`、`native/windows/AppIcon.ico` SHA256 `243041D39B65D0F795EE6CAB004CB4C2318AF4C3BE5C34953F48AEFF7665B4AA` 均未变；预览见 `build/icon-candidate-koi-bend/previews/icon-koi-before-after-v138.png` 等。按用户指示本版不应用。

## 三、已知局限
- Windows 端已完成本地双 WebView2 真实验收并随 v1.3.8 正式发布；安卓端为同 Release 内的独立更新（1.3.3 / versionCode 21），验收证据与说明见 `release-notes-1.3.3-android.md`。
- 落花小水纹持续时间很短（约 0.6–0.8 秒），全屏 PNG 截图编码约 2 秒会错过该瞬态，因此触水关键帧采用局部裁剪快速截图；全屏阶段 1/3/4 仍为原尺寸截图。
- 图标新候选仅提供预览；红鲤整体左移 26px、头鼻贴近黄鱼禁区边界，是否应用待用户确认。