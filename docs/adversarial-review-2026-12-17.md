# SkyPond（半亩方塘）v1.3.2 对抗性审查报告

> 审查日期：2026-12-17 ｜ 复核更正：2026-12-18（桌面常态实为 zen/壁纸精简形态；详见开头「更正记录」）
> 审查对象：`D:\Apps\SkyPond-src`（git HEAD `1239816`，工作区干净），并比对发布态 `D:\Apps\SkyPond\web`（`app.js` SHA256 与源码一致）
> 审查方式：静态读码（index.html / style.css / app.js / core.js / art.js / gl.js / scene.js / now.js / audio.js / native/windows / android / scripts / tests / workflows）+ 13 张 `docs/screenshots/*-v132.jpg` 截图核对 + 只读运行 `node --test tests/*.test.cjs`（155/155 通过）与 `node scripts/version.mjs check`（通过）
> 约束：本报告只做审查与建议，**未修改任何源码、配置或发布目录，未构建、未联网、未 git 提交**
>
> **证据分级约定**（全文每条问题均标注）：
> - **已验证事实**：直接从源码/配置/截图/命令输出核对，可逐行复核。
> - **需运行验证的推测**：代码路径或 CSS 规则已确认，但最终视觉/性能/真机结果需实际运行或真机测量。
> - **审美主观建议**：基于设计判断的艺术指导意见，不涉及功能对错。

---

## 更正记录 / 复核说明（2026-12-18）

**触发**：用户指出原报告 AE-01 把「设置页/普通过渡态」里的元素算成了桌面常态；桌面实际显示的是**沉浸模式（zen）**，桌面只有时间卡片和诗词，并非六层浮动。

**复核结论：用户纠正成立。** 逐条核对 `index.html`、`style.css`、`app.js`、`native/windows/PondWindows.cs`、`android/.../PondWeb.java` 的显隐规则与默认配置后确认：

1. **桌面/zen 常态只有 2 个固定元素**：右上**精简信息卡** + 右侧**竖排诗**（zen 会话下另加右下「退出沉浸 Esc」按钮与短暂 toast；Windows/安卓壁纸层无退出按钮、无 toast）。不存在「同屏六层」，不存在「一卡包七组信息」，不存在「底部四层」，也不存在「同屏三处诗句」。
2. **六层只属于普通交互界面**：网页/Windows 交互窗口**未进入 zen 时**的完整界面，以及**安卓 App 主界面**（含底栏 dock）。原报告依据 `index.html` 全量 DOM 与 `docs/screenshots/phone-feed-v132.jpg`（实为**安卓 App 主界面**，有 dock，并非壁纸或 zen）推断「桌面首屏」，未套用 `.zen` / `.wallpaper` / `body.android` 的覆盖规则，属于范围误判。
3. **zen 的可见元素清单**（网页/Windows 交互窗口/安卓 App 会话）：
   - 右上精简信息卡（仅非安卓）：时间 `#clock`、日期星期 `#calendar`、农历 `#lunar`、天气图标 `#weather-symbol` + 温度 `#temperature`（仅跟随天气时有值）、位置 `#weather-location`（未开启自动天气或无位置时显示「池畔时光」，`app.js:516`）、卡脚注脚 `#weather-note`（`moodLine()` 短句）；**隐藏**：设置齿轮 `#wf-gear`、节气 `#solar-term`、每日寄语 `#daily-quote`（`style.css:110`）。
   - 右侧竖排对联 `#verse`（含朱印「半亩」；≤600px 时朱印隐藏，`style.css:59`）。
   - 右下「退出沉浸 Esc」按钮 `#exit-zen`（默认 45% 透明，hover 100%，`style.css:3`）。
   - 短暂 `#toast`（若有触发；非 `.ui`）。
   - **隐藏**：品牌牌匾 `.masthead`、鱼数/投喂统计 `.pond-meta`、底部整块 `.bottom-ui`（教学提示 `#pond-hint` + 六按钮 `.dock` + 时钟调整条）——全部属于 `.ui`，由 `.zen .ui{opacity:0;pointer-events:none}`（`style.css:57`）隐藏并设 `inert`（`app.js:1118`）。
   - 安卓 App 的 zen：右上卡整体被 `body.android .weather-float{display:none!important}`（`style.css:146–147`）隐藏；可见为底部/自定义位置的时间卡 `#android-time-card`（时间+日期星期+农历）+ `#verse` + `#exit-zen` + toast。
4. **Windows 壁纸进程与 zen 的关系（重要事实）**：Windows 壁纸窗口加载 `https://pond.local/index.html?mode=wallpaper`（`PondWindows.cs:52`），页面只加 `body.wallpaper` 类（`app.js:314–315`），**不会自动进入 zen**；`zen` 初值 `false`（`app.js:308`），也不写入设置或存档、不跨窗口同步，只有点击底栏沉浸按钮、按 `H`、设置里的「全屏观鱼」或录制视频时才会 `setZen(true)`（`app.js:1017,1119,1120,1117`）。`?mode=wallpaper` 的可见内容与 zen 同构：精简信息卡 + 竖排诗；区别仅在于 `.wallpaper` 把 `.ui`、`.zen-exit`、`#toast` 全部隐藏（`style.css:67`），卡片纯展示不可点。**因此无论把用户桌面理解为 zen 还是会话外的壁纸形态，桌面视觉都由「精简卡 + 竖排诗」两项构成，结论一致。** 另请注意：zen 是会话态，刷新/重开网页或重开交互窗口会回到完整普通界面；若希望“开机即 zen”，当前代码没有这个持久化行为。

**各状态可见性矩阵（源码核对结果）**

| 状态 | 触发 / 适用 | 常驻可见元素 | 隐藏 / 不可交互 |
| --- | --- | --- | --- |
| 交互窗口/网页 普通态（首次、未进 zen） | 直接打开网页、双击托盘打开交互窗口 | `.masthead` 品牌卡 + **完整** `.weather-float`（时间/日期/农历/节气/天气+温度/齿轮/每日寄语/位置/卡脚注脚）+ `.verse` + `.pond-meta` + `.bottom-ui`（`#pond-hint` + `.dock`）= 6 层 | 无（对话框未打开） |
| 安卓 App 普通态 | 点开 App 图标（`?android=1`） | `.masthead` + `#android-time-card`（时间/日期/农历）+ `.verse` + `.pond-meta` + `.bottom-ui` = 6 层（`.weather-float` 被安卓规则隐藏） | `.weather-float`（含节气/每日寄语/天气/城市） |
| 设置/四时/我的锦鲤面板打开态 | 点底栏面板按钮 | 普通态背景 + `dialog#panel`（`.eyebrow`、标题、面板内容、footer）；与桌面常态无关 | 其他底栏操作被 dialog 暂代 |
| zen 沉浸（网页 / Windows 交互窗口） | 点沉浸按钮、按 H、设置「全屏观鱼」 | **精简 `.weather-float`**（时间/日期/农历/天气图标+温度/位置/卡脚注脚；无齿轮、节气、寄语）+ `.verse`（含朱印）+ `#exit-zen` + 短暂 toast | `.masthead`、`.pond-meta`、`.bottom-ui`（`#pond-hint`、`.dock`、时钟调整条） |
| 安卓 App zen | 同上 | `#android-time-card`（时间/日期/农历）+ `.verse`（≤600px 无朱印）+ `#exit-zen` + toast | `.weather-float`、`.masthead`、`.pond-meta`、`.bottom-ui` |
| Windows 壁纸进程 `?mode=wallpaper` | 开机/每屏壁纸窗口（不会自动 zen） | **精简 `.weather-float`**（同 zen 卡内子项）+ `.verse`（含朱印）；2 项 | 所有 `.ui`（`.masthead`/`.pond-meta`/`.bottom-ui`）、`#exit-zen`、`#toast` |
| Android 动态壁纸 `?android=1&mode=wallpaper` | 桌面壁纸服务 | `#android-time-card`（时间/日期/农历）+ `.verse`（≤600px 无朱印）；2 项 | 所有 `.ui`、`.weather-float`、`#exit-zen`、`#toast` |

**被更正条目一览（旧 → 新）**

| 编号 | 原报告判定 | 复核后结论 | 级别变化 |
| --- | --- | --- | --- |
| AE-01 | P0：桌面默认同屏 6 层 + 完整卡一卡包七组 | 六层/七组只在**交互窗口/网页普通态与安卓 App 主界面**；桌面/zen 为精简卡+竖诗 2 项 | **P0 → P2** |
| MI-01 | P1：pond-hint 常驻 + 安卓底部四层，称"与壁纸沉浸定位相悖" | 提示与底栏在 zen/壁纸中均被 `.ui` 规则隐藏；问题只在普通交互态与安卓 App 主界面 | **P1 → P2** |
| MI-05 | P1：同屏三处诗句，"桌面/网页端" | 桌面/zen/壁纸为 2 处（竖诗+卡脚注脚，每日寄语被隐藏）；安卓为 1 处（仅竖诗）；三处只在交互窗口/网页普通态 | **P1 → P2** |
| MI-06 | P1：四时面板 weather-info 与 now-card 重复 | **仅四时面板打开态**，与桌面常态无关；结论本身成立 | P1 不变（范围注明） |
| AE-07 | P2：竖排诗压鱼群、移动端朱印消失 | 竖排诗在桌面/zen/壁纸均显示，是桌面仅有的两元素之一；问题成立且更直接关系桌面观感 | P2 不变（范围注明） |
| AE-08 | P2：安卓时间卡与品牌卡割裂、168px 死区、底部四层 | 只适用于**安卓 App 普通主界面**；安卓 App zen 与动态壁纸均为「时间卡+竖诗」2 项 | P2 不变（范围收窄） |
| FR-06 | P2：zen 不彻底，仍留天气卡、竖诗、退出按钮 | 前提不成立：zen 有意与桌面显示一致（`style.css:109` 注释），精简卡+竖诗不是缺陷；仅退出按钮偏隐蔽 | **撤销缺陷，降为 P3 建议** |
| FR-01 | P1：toast 与 masthead 重叠被压 | 仅交互窗口/网页普通态成立；zen 中 masthead 隐藏、壁纸层 `#toast` 被隐藏 | P1 不变（范围注明） |
| FR-02 | P1：reduced-motion 对老存档失效 | 不变；受影响最大的是桌面/zen 精简卡里的时钟翻牌（每分钟都在可见区域） | P1 不变 |
| FR-07 | P2：桌面同屏 3 块毛玻璃 | 普通交互态最多 3 块（品牌卡/天气卡/dock）；zen 为 2 块（精简卡+退出按钮）；壁纸 1 块（精简卡） | P2 不变（范围修正） |
| MI-07 | P2：英文 eyebrow / 品牌副标题 4 处 | 品牌英文副标题仅普通态/安卓 App 可见（桌面/zen 隐藏）；面板内 3 处仍成立 | P2 不变（范围注明） |
| AE-10 | P2：桌面端字号偏小 | 桌面/zen 受影响的是精简卡内 8–10px 小字与 13–16px 竖诗；dock/meta 11px 等属普通交互态 | P2 不变（证据拆分） |
| AE-04 / AE-05 | P1：字体五族/6px；玻璃卡/图标/绿勾 | 6px 英文副标题与图标/绿勾/dock 属普通态与面板；桌面/zen 仍直接受「玻璃精简卡」与卡内小字影响 | P1 不变（范围注明） |

**统计变化**：P0 1 → **0**；P1 13 → **11**；P2 20 → **22**；P3 3 → **4**（总 37 条不变）。**本次更正后全文无 P0 问题**；工程侧最高仍为 P1。

---

## 一、执行摘要

**一句话总评：池塘画面本体已经是「江南园林一池」的唯美底子；桌面常态（zen / 壁纸层）其实相当克制——只剩「精简信息卡 + 竖排诗」两样；但一旦打开交互窗口、网页或安卓 App 的普通界面，UI 又立刻变成信息密集的玻璃拟态后台，设置面板与长文案更是把帮助文档塞进界面。工程质量高于个人项目平均线，但发布链路有缓存令牌停更、安卓兜底图缺失两个硬伤。**

1. **极简只在「桌面/zen 常态」成立，普通交互界面与设置面板没有落地（用户最核心的诉求）**：桌面/zen 只有精简信息卡（时间、日期、农历、天气图标+温度、位置、卡脚注脚）与竖排诗，每日寄语、节气、齿轮、底栏、统计与教学提示均隐藏——这一点做得对。但**进入交互窗口/网页普通态或安卓 App 主界面**时仍是同屏 6 层浮动 UI，右上卡恢复完整形态（含齿轮、节气、寄语共七组信息）；设置面板 16 行几乎每行挂一段 10px 灰色小说明；安卓设置页单段锁屏说明约 330 字；交互窗口普通态同屏并存三处诗句/寄语（桌面/zen 已自动降到两处）。这是典型的「把帮助文档和排障手册塞进界面」。
2. **审美两层皮（交互界面与面板为主，桌面/zen 的玻璃精简卡同样受影响）**：画面是工笔荷塘、朱红双鲤太极印、竖排诗；交互界面与面板的 UI 却是半透明奶白毛玻璃 + 10–12px 模糊 + 14–20px 大圆角 + 1.5px 通用线性图标 + 原生绿色勾选框 + 8px 全大写英文 eyebrow；桌面/zen 虽只剩一张精简卡与竖排诗，但这张卡正是同一套玻璃材质与 8–10px 小字。中国风在桌面只靠「印章」和「诗」两个符号在撑。全站散落 165 个去重十六进制色值、21 档字号（最小 6px）、字体五族混用，`--paper/--ink/--accent` 等 7 个令牌只在声明处出现。夜间信息卡用 65% 半透明亮灰底配浅字（桌面/zen 可见），静态合成对比度约 **2.1:1**，像「白天的卡片忘了关灯」。
3. **前端交互有可见缺陷**：`#toast` 未设 z-index，在交互窗口/网页普通态与 z-index:2 的 `.masthead` 同为顶部居中且纵向重叠（CSS 层叠已确认，视觉结果需运行确认；zen 下 masthead 已隐藏，壁纸层 `#toast` 被隐藏）；系统「减弱动态效果」只在首次访问（无存档）时生效，老存档用户永远拿不到 `body.reduced-motion`——受影响的桌面/zen 精简卡里的时钟翻牌每分钟都在可见区，受影响最直接；交互界面/面板中的 dock 无任何 tooltip；8–10px 小字对比度实测仅 2.36–3.85:1（含桌面/zen 精简卡的 8–10px 日期/农历/脚注）；canvas 与竖排诗不在焦点环选择器内；设置面板「换一句」按钮在窄屏被压成两行。
4. **发布链路风险（技术可复现）**：资源缓存令牌 `?v=130` 与 `sw.js` 的 `V='130'` 连续两个版本（1.3.1 / 1.3.2）没有递增，`version.mjs check` 也不校验，无任何测试守护；`_headers` 对 JS/CSS 设了 `max-age=3600`，SW 对图片是 cache-first——老用户在发版后可能继续看到旧脚本与新资源混用，或长期看到旧图标/印章。安卓壁纸的失败兜底 `getAssets().open("assets/pond.jpg")` 指向一个**仓库和 APK 白名单里都不存在**的文件，安全网实际失效。
5. **工程债**：`app.js` 1146 行、最长单行 4555 字符、单文件承担十类职责，三个面板全是超长 `innerHTML` 模板；跨窗口存档合并是整文档墙钟 `rev` 的「后写赢」，并发编辑存在丢更新窗口；155 个测试以「源码字符串/正则镜像 + 纯函数 VM 抽取」为主，没有 app.js 的 DOM/桥接行为测试，CI 无 lint、无资源存在性门禁。
6. **严重级别分布**：P0 × 0、P1 × 11、P2 × 22、P3 × 4（共 37 条）。原 P0 条目 AE-01 经 2026-12-18 复核下调为 P2（桌面/zen 常态实为精简卡+竖诗，六层仅存在于交互窗口/网页普通态与安卓 App 主界面，详见开头更正记录）。**工程侧未发现可直接利用的安全漏洞或已发生的数据丢失，最高为 P1。**

---

## 二、Top 问题优先级表

> 下表和全文级别均为 **2026-12-18 复核更正后** 的结果（P0 已清零；原 P0 AE-01 下调为 P2，MI-01/MI-05 由 P1 下调为 P2，FR-06 由 P2 降为 P3，详见开头更正记录）。

| 排名 | 编号 | 问题 | 维度 | 级别 | 证据类型 | 工作量 |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | MI-02 | 设置面板 16 行小说明 + 诗意填充 + 底部快捷键 footer（仅面板打开态） | 极简信息设计 | P1 | 已验证事实 | S |
| 2 | MI-03 | 安卓设置页 330 字锁屏 note、引擎技术行、vivo 提示常驻（仅面板打开态） | 极简信息设计 | P1 | 已验证事实 | M |
| 3 | EN-02 | 缓存令牌 `?v=130` 停更两版且无门禁；SW 清单缺 pages.css | 发布风险 | P1 | 已验证事实 | M |
| 4 | EN-01 | 安卓壁纸失败兜底 `assets/pond.jpg` 不存在，安全网失效 | 发布风险/健壮性 | P1 | 已验证事实 | S |
| 5 | AE-03 | 夜间信息卡亮灰块 + 浅字，静态对比约 2.1:1（桌面/zen 精简卡直接可见） | 配色 | P1 | 已验证事实 | S |
| 6 | AE-02 | 设计令牌形同虚设：7 变量仅声明处用、165 个散落 hex、两套令牌 | 配色/工程 | P1 | 已验证事实 | M |
| 7 | AE-04 | 字体五族混用、字号 21 档、卡内小字 8–10px、手机英文副标题 6px | 字体排版 | P1 | 已验证事实 | M |
| 8 | AE-05 | 玻璃拟态 + 大柔影 + 线性图标 + 原生绿勾 = SaaS 模板感（桌面精简卡同材质） | 意象装饰 | P1 | 已验证事实 | M |
| 9 | FR-01 | 顶部 toast 与 masthead 同位层叠且被 z-index 压盖（仅交互窗口/网页普通态） | 前端视觉/交互 | P1 | 已验证事实 + 需运行确认 | S |
| 10 | FR-02 | reduced-motion 对老存档失效，多处动画未覆盖（含桌面/zen 时钟翻牌） | 可访问性 | P1 | 已验证事实 | S |
| 11 | MI-06 | 四时面板 weather-info 与 now-card 状态三重重复（仅四时面板打开态） | 极简信息设计 | P1 | 已验证事实 | S |
| 12 | AE-01 | 交互窗口/网页/安卓 App 普通态六层浮动 + 完整卡七组信息（桌面/zen 不成立） | 审美/极简 | P2（原 P0，已下调） | 已验证事实 | M |
| 13 | MI-01 | pond-hint 常驻 + 安卓 App 主界面底部四层（桌面/zen 已隐藏） | 极简信息设计 | P2（原 P1，已下调） | 已验证事实 | S |
| 14 | MI-05 | 交互窗口/网页普通态三处诗句并存（桌面/zen 2 处，安卓 1 处） | 极简信息设计 | P2（原 P1，已下调） | 已验证事实 | S |
| 15 | EN-03 | 跨窗口存档整文档墙钟 rev LWW，并发编辑可丢更新 | 状态管理 | P2 | 已验证事实 + 需运行确认时序 | M |
| 16 | EN-04 | app.js 1146 行 / 4555 字符单行 / 十类职责 | 架构 | P2 | 已验证事实 | L |
| 17 | EN-06 | 测试以源码镜像为主，无 app.js 行为测试；CI 无 lint/资源门禁 | 测试与 CI | P2 | 已验证事实 | L |
| 18 | FR-04 | 微字号 + 低对比度：8–10px 小字实测 2.36–3.85:1 | 前端视觉/可访问性 | P2 | 已验证事实（毛玻璃上需运行确认） | M |
| 19 | AE-07 | 竖排诗常驻桌面/zen 鱼群主区、与鱼重叠，移动端朱印消失 | 意象装饰/留白 | P2 | 已验证事实 + 审美主观建议 | S/M |
| 20 | EN-09 | 安卓帧桥在 drawBitmap 前关闭 HardwareBuffer（需真机验证） | 健壮性 | P2 | 需运行验证的推测 | S |

> 完整 37 条问题见第三节；同维度内按严重度排序。

---

## 三、按维度逐条问题清单

### 3.1 前端视觉与交互（FR）

#### FR-01 顶部 toast 与 masthead/weather-float 同位层叠，且被 z-index 压在毛玻璃卡之下（仅交互窗口/网页普通态）
- **严重级别**：P1（2026-12-18 复核：范围限定为交互窗口/网页普通态；zen 与桌面壁纸不受影响，级别不变）｜ **类别**：前端视觉 / 交互 ｜ **证据类型**：已验证事实（CSS 几何与层叠）+ 需运行验证的推测（实际遮挡观感）
- **证据**：
  - `index.html:95`：`<div id="toast" role="status" aria-live="polite"></div>`
  - `style.css:3`：`#toast{position:absolute;top:calc(30px + var(--safe-top,0px));left:50%;...max-width:80vw;text-align:center}`——无 z-index；同文件 `.masthead{...top:calc(34px + var(--safe-top,0px));...z-index:2}`，`style.css:89` `.weather-float{...top:calc(34px + var(--safe-top,0px));...z-index:2}`
  - `style.css:59`（≤600px）：`#toast{top:calc(206px + var(--safe-top,0px));...}` 与同媒体 `.masthead{...top:calc(168px + var(--safe-top,0px));...}` 同样重叠
  - 其他状态对照：`style.css:67` `.wallpaper .ui,.wallpaper .zen-exit,.wallpaper #toast{display:none!important}`——桌面壁纸层不显示 toast；`style.css:57` `.zen .ui{opacity:0;pointer-events:none}`——zen 下 masthead 透明、天气卡为精简形态，toast 在顶部独立出现，无遮挡
  - 高频触发点：`app.js:370` toast 3.2 秒自动消失；`app.js:441`（鱼食密了）、`app.js:446`（切换观鱼）、`app.js:1127`（声音开关）、`app.js:423`（自动降精度）都会弹 toast
- **问题与影响**：**仅发生在交互窗口/网页的普通态**（masthead 与完整天气卡同时显示时）：toast 纵向约 y30–70，品牌卡从 y34 起、高约 90px 且水平居中，两者重叠；`.masthead` 与 `.weather-float` 为 z-index:2，`#toast` 为 z-auto，绘制顺序上 toast 被毛玻璃品牌卡（`background:#eef1df85` + `backdrop-filter:blur(12px)`，`style.css:58`）压住、文字被糊掉。手机宽普通态 top:206 与 masthead top:168 也重叠。用户在投喂、切声音后可能看不到反馈。zen/桌面壁纸中不存在此问题。
- **修改建议**：把 toast 移出顶部卡片争位区，例如 `#toast{top:auto;bottom:calc(120px + var(--dock-inset,0px) + var(--safe-bottom,0px));z-index:100000}`；或保持顶部但 `top:calc(128px + var(--safe-top,0px));z-index:100000`，手机端同步改到 masthead 之下（或直接用底部方案）。
- **预估工作量**：S（<2h，纯 CSS + 多宽度目测）
- **验收点**：1280/1920 桌面宽与 360/390 手机宽下触发投喂、声音开关 toast，均完整可见、不与品牌卡/天气卡重叠。

#### FR-02 系统「减弱动态效果」对老存档用户失效，寄语/按钮动画未覆盖
- **严重级别**：P1 ｜ **类别**：可访问性 ｜ **证据类型**：已验证事实
- **证据**：
  - `app.js:311`：`const prefersReduced=matchMedia('(prefers-reduced-motion: reduce)').matches;`
  - `app.js:346`：`if(prefersReduced&&!saved){settings.speed=.4;settings.quality='eco';document.body.classList.add('reduced-motion');}`——`body.reduced-motion` 的添加被 `!saved` 绑定，有存档的老用户永远不会加类
  - `style.css:57`：`body.reduced-motion .ui{transition:none}`；`style.css:68`：`body.reduced-motion .fc-d{animation:none !important}`
  - 漏网页：`style.css:74` `.daily-quote.flip{animation:quoteFlip .36s ease}`、`style.css:3` `.dock-button{...transition:background .2s,transform .2s}`、`#toast{...transition:.25s}`、`style.css:44` `#loop-capsule{...transition:opacity .3s ease,transform .3s ease}`
  - 对照：`scene.js:334` 直接读 `matchMedia('(prefers-reduced-motion: reduce)')` 关闭闪电，说明项目知道该偏好，但只在首访路径用了一次
- **问题与影响**：前庭敏感用户或任何回访用户开启系统「减弱动态效果」后，仍会看到时钟翻页、寄语翻转、按钮位移；CSS 里的 reduced-motion 规则对老用户形同虚设，属于明确逻辑缺陷。
- **修改建议**：① 把 `document.body.classList.add('reduced-motion')` 移出 `!saved`（speed/quality 的默认降级仍可只对首访执行）；② 增加全局兜底 `@media (prefers-reduced-motion: reduce){*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}}`。
- **预估工作量**：S（<2h）
- **验收点**：已有 localStorage 存档的浏览器开启系统减弱动态后刷新，时钟不翻页、寄语不翻转、dock/toast 无过渡动画。

#### FR-03 缺少浮动提示与焦点可见性：dock 无 tooltip、焦点环漏掉 canvas/诗句、空格投喂与焦点耦合
- **严重级别**：P2 ｜ **类别**：交互 / 可访问性 ｜ **证据类型**：已验证事实（实际焦点外观需运行验证）
- **证据**：
  - `index.html:76–83`：compact 图标按钮（声音/设置/沉浸）只有 `aria-label`（如 `aria-label="池塘设置"`），无 `title`；`我的锦鲤`、`四时` 按钮也无 `title`；全仓 `title=` 仅 `app.js:800–801` 两处（节气），`tooltip` 无实现
  - `style.css:3`：`button:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid #577363}`——不含 `canvas` 与 `[role=button]`；`index.html:47` `<canvas id="world" tabindex="0" aria-label="交互池塘：点击水面投喂锦鲤，按空格在中央投喂">`；`index.html:71` `<div class="verse ui" id="verse" role="button" tabindex="0" ...>`
  - `app.js:397`：`canvas.addEventListener('keydown',e=>{if(e.code==='Space'){e.preventDefault();feedAt(width*.5,height*.5);}})`——空格只在 canvas 聚焦时生效；`app.js:1120` 全局 keydown 只处理 `Esc` 与 `H`
- **问题与影响**：① 交互界面/面板的鼠标用户 hover 图标按钮没有任何名称提示，三个纯图标按钮尤其靠猜（dock 仅普通态可见，桌面/zen 不显示）；② Tab 到画布/竖排诗时没有品牌焦点环（竖排诗在 zen 下 `inert`、`pointer-events:none`，仅普通态可聚焦）；③ 用户点过 dock 按钮后焦点停在按钮上，此时按空格会再次触发按钮（例如重复切投喂模式）而不是 `aria-label` 承诺的「空格在中央投喂」；④ 触屏用户没有任何提示即无法知道按钮名称。
- **修改建议**：① 给全部 dock 按钮补轻量浮动提示：原生 `title`（`title="投喂（空格）"`、`title="我的锦鲤"`、`title="四时"`、`title="声音：开/关"` 随 `updateSoundButton` 同步、`title="池塘设置"`、`title="沉浸模式（H）"`），进阶用 `.dock-button[data-tip]::after` 自绘（hover/focus-visible 显示、`@media (hover:none)` 隐藏）；② 焦点环选择器补 `canvas:focus-visible,[role=button]:focus-visible`；③ 全局 keydown 在非表单、dialog 未开时把空格路由到中央投喂（按钮上的空格仍保留按钮行为），或点击 dock 后把焦点还给 canvas。
- **预估工作量**：S（title + 焦点环）/ M（自绘 tooltip）
- **验收点**：桌面 hover 与键盘 focus 任一 dock 按钮出现名称提示；Tab 到画布/诗句有品牌焦点环；焦点在 dock 上按空格不误触、aria-label 承诺与实际一致（需运行验证）。

#### FR-04 系统性微字号 + 低对比度：8–10px 小字实测 2.36–3.85:1
- **严重级别**：P2 ｜ **类别**：前端视觉 / 可访问性 ｜ **证据类型**：已验证事实（按不透明近似底色计算；毛玻璃真实背景需运行取色）
- **证据**（WCAG 相对亮度计算，底色取面板/卡片不透明近似值）：
  - `style.css:3` `.eyebrow{font-size:8px;color:#99a08d}` on `#f6f4ea` = **2.45:1**
  - `style.css:3` `.small-note{font-size:10px;color:#909780}` = **2.75:1**；`.setting-row small{font-size:10px;color:#949c87}` = **2.59:1**
  - `style.css:3` `.description{font-size:11px;color:#85917e}` = **3.00:1**
  - `style.css:4` `.dialog-footer{font-size:10px;color:#99a28f}` = **2.41:1**；`.now-title span{font:8px sans-serif;...color:#a2a894}` = **2.36:1**
  - `style.css:3` `.rank-info small{font-size:9px;color:#96a08c}` on `#fbfbf1` = **2.62:1**；`.edit-fish{font-size:9px;color:#8c9880}` = **2.92:1**
  - `style.css:59`（≤600px）`.masthead p{font-size:6px;letter-spacing:1.4px}`
  - 截图：`docs/screenshots/settings-v132.jpg`、`phone-panel-v132.jpg` 中灰字明显偏淡
- **问题与影响**：WCAG AA 正文要求 4.5:1；大量 8–10px 灰字既小又淡，户外/低亮度/高 DPI 手机上难辨认；说明性文字集中在交互界面与面板，但**桌面/zen 精简卡内也有同量级小字**（`#calendar/#lunar` 10px、`.wf-verse` 10px、手机 ≤600px 下 8–9px），同样受影响。「极简」不等于「淡到看不见」。
- **修改建议**：说明性小字统一 ≥11px 且对比 ≥4.5:1（如 `#66715f` on `#f6f4ea` ≈ 4.6:1，按设计稿微调）；装饰性英文 eyebrow/品牌副标题随 MI-07 删除；`.edit-fish` 提到 11px 并加大点击区；`.masthead p` 6px 规则删除或并入品牌方案。
- **预估工作量**：M（半天，逐处调色并回归日夜两套主题）
- **验收点**：对比度工具抽查 ≥10 处小字均 ≥4.5:1；手机截图说明文字清晰可辨。

#### FR-05 窄屏布局缺陷：「换一句」按钮折行、1000px 断点 masthead 跳变
- **严重级别**：P2 ｜ **类别**：前端视觉 / 交互 ｜ **证据类型**：已验证事实（折行见截图；断点观感需运行验证）
- **证据**：
  - 截图 `docs/screenshots/settings-v132.jpg`：诗句行右侧按钮被压成两行「换一 / 句」
  - 根因：`app.js:1111` 诗句行 `<div class="setting-row"><div>诗句<small>…</small></div><button id="next-verse" class="secondary" type="button">换一句</button></div>`；`style.css:3` `.setting-row{display:flex;align-items:center;justify-content:space-between;gap:20px}` 未设 flex-wrap，`.secondary{padding:11px 18px;...}` 无 `white-space:nowrap`、无 `flex-shrink:0`
  - 断点：`style.css:3` `.masthead{top:calc(34px + ...)}` → `style.css:59` `@media(max-width:1000px){.masthead{top:calc(172px + ...)}}` → `@media(max-width:600px){.masthead{top:calc(168px + ...)}}`，跨 1000px 时品牌卡从顶部 34px 跳到 172px
  - 死样式与无效选择器：`style.css:59` 的 `.weather-card/.wc-top/.wc-when/.weather-line/.weather-foot/.top-center`、`.dock-button[data-panel=ranking]`，以及 `style.css:76` `.term-day .weather-card` 在全仓 HTML/JS 零引用（详见 EN-12）
- **问题与影响**：折行按钮显得粗糙且点击区变形（设置面板打开态）；跨断点拖拽窗口时品牌卡突然下跳（仅交互窗口/网页普通态；`.masthead` 属 `.ui`，zen/桌面壁纸中隐藏）；死规则误导维护者。
- **修改建议**：① `#next-verse{flex-shrink:0;white-space:nowrap}` 或 `.setting-row .secondary{flex-shrink:0}`；② masthead 下移值改为由右上卡实际高度推导（顶部 flex 容器/变量），消除 1000px 硬跳变；③ 死样式清理见 EN-12。
- **预估工作量**：S（按钮修复）/ M（断点重构）
- **验收点**：360/390/768/1024/1280 宽度下「换一句」单行不折行、无重叠；跨 1000px 无明显跳变。

#### FR-06【已更正：撤销缺陷定性，降为 P3 建议】沉浸模式（zen）与桌面形态一致，仅退出按钮偏隐蔽、命名易误解
- **严重级别**：P3（2026-12-18 由 P2 下调；原「zen 并不彻底」前提不成立）｜ **类别**：交互 / 视觉 ｜ **证据类型**：已验证事实 + 审美主观建议
- **更正说明**：原条把 zen 保留天气卡与竖排诗当作缺陷，是误判。CSS 注释与规则表明这是有意设计：`style.css:109–110` 写明「精简形态：壁纸层与全屏时隐藏齿轮、节气、寄语，卡片与桌面显示一致」，`style.css:113` `.zen .weather-float{opacity:1;pointer-events:none}`、`style.css:116` `.zen #verse{opacity:1!important;pointer-events:none}`。**zen 的可见清单**：精简天气卡（`#clock` 时间、`#calendar` 日期星期、`#lunar` 农历、`#weather-symbol`+`#temperature` 天气、`#weather-location` 位置、`#weather-note` 卡脚注脚；齿轮 `#wf-gear`、节气 `#solar-term`、每日寄语 `#daily-quote` 隐藏）+ 竖排诗 `#verse`（含朱印；≤600px 隐藏朱印）+ 右下 `#exit-zen`「退出沉浸 Esc」+ 短暂 toast；品牌卡、统计、底栏/教学提示全部淡出并 inert（`app.js:1118`）。安卓 App 的 zen 为 `#android-time-card`（时间/日期/农历）+ 竖排诗 + 退出按钮 + toast。
- **证据**：
  - `style.css:57`：`.zen .ui{opacity:0;pointer-events:none}`；`style.css:110`：`.zen .wf-gear,.zen #solar-term,.zen .daily-quote{display:none}`；`style.css:113/116` 保留精简卡与竖诗
  - `style.css:3`：`.zen-exit{...opacity:.45;font-size:11px;...backdrop-filter:blur(10px)}`，`.zen-exit:hover{opacity:1}`；`style.css:67` `.wallpaper .zen-exit{display:none!important}`（壁纸层没有退出按钮）
  - `app.js:1118` `setZen()`；`app.js:308` `zen=false` 初值；`zen` 不写入 `settings`/存档、不跨窗口同步，刷新或重开回到普通完整界面
  - 截图：现有 `docs/screenshots/` 无 zen/桌面精简卡带 UI 截图（`hero-*` 为无 UI 纯池塘）
- **问题与影响**：zen 与桌面显示一致是产品一致性，不应扣分；残留体验点只有两个：①「退出沉浸」按钮默认 45% 透明、11px，静止时偏隐蔽，触屏用户可能不知道怎么退出（尤其若把 zen 当桌面常态）；②「沉浸」一词容易让用户期待「只剩池塘画面」，与保留精简卡 + 竖诗的实际设计有认知差。另注：**zen 是会话态，不持久化、不跨窗口同步**；Windows 壁纸进程走 `?mode=wallpaper`，默认不会进入/保持 zen（但可见内容等同 zen 去掉退出按钮与 toast）。
- **修改建议**：① 退出按钮默认不透明度提到 0.65–0.75，或静止 3 秒才淡到 0.5、鼠标移动/触摸恢复 1；② 保留精简卡与竖排诗，不改 zen 的构成；③ 首次进入 zen 用一次 toast 说明「沉浸模式：只留时间卡与诗；Esc 或右下角退出」；④ 若确有用户要"纯池塘"，另设独立开关（如「隐藏全部文字」），不要改 zen 默认；⑤ 若希望"桌面保持 zen"，需要把该偏好持久化并同步到壁纸进程（当前没有）。
- **预估工作量**：S（<2h）
- **验收点**：zen 下常驻可见=精简卡+竖排诗+退出按钮（壁纸层无退出按钮）；退出按钮静止时截图确认可发现；桌面/zen 两元素构成不被改动。

#### FR-07 多层毛玻璃叠加，弹窗打开时池塘仍满帧渲染，低端机可能掉帧
- **严重级别**：P2 ｜ **类别**：性能观感 ｜ **证据类型**：需运行验证的推测（表面数量与渲染循环为已验证事实，实际帧率需真机/集显测量）
- **证据**：
  - 毛玻璃表面：`style.css:3` `.dock{...backdrop-filter:blur(10px)}`、`.zen-exit{...backdrop-filter:blur(10px)}`、`dialog::backdrop{...backdrop-filter:blur(7px)}`；`style.css:36` `dialog.loop-overlay::backdrop{...backdrop-filter:blur(6px)}`；`style.css:58` `.masthead{...backdrop-filter:blur(12px)}`；`style.css:89` `.weather-float{...backdrop-filter:blur(10px)}`；`style.css:151` `body.android #android-time-card{...backdrop-filter:blur(10px)}`
  - `app.js:421`：`frame()` 持续 `requestAnimationFrame`，仅 `paused || document.hidden || !renderer` 早退；`app.js:430–431` 每帧 `scene.draw + renderer.render + drawLabels + drawPreview`
  - 已有自适应：`app.js:381` dpr 按 `perf.scales` 降级、`app.js:423` 掉帧自动 `perf.level++` + toast，但未降级 backdrop-filter、弹窗打开时不降帧
- **问题与影响**：**交互窗口/网页普通态**同屏最多 3 块毛玻璃（`.masthead`、`.weather-float`、`.dock`）；**zen** 为 2 块（精简天气卡 + `.zen-exit`）；**桌面壁纸层**为 1 块（精简天气卡，安卓为 `#android-time-card`）；打开设置面板时再叠一层全屏 `dialog::backdrop` 模糊，模糊对象是每帧变化的 WebGL 池塘；在低端 Windows 集显、安卓中低端机上可能弹窗滚动掉帧、发热/耗电增加（桌面壁纸层仅 1 块，风险低于普通态）。
- **修改建议**：① `effectiveQuality()==='eco'` 或 `perf.level>0` 时给 `body` 加类关闭 backdrop-filter，改用高不透明度纯色底；② 弹窗（dialog.open）期间把场景粒子/涟漪降到 30fps 或暂停重绘（保留静态帧），关闭恢复；③ 真机用 `app.js:425` 的 `[pond] fps` 日志对比验证。
- **预估工作量**：M
- **验收点**：低端安卓机/集显 Windows 打开设置面板并滚动时帧率 ≥30fps（console `[pond]` 日志），无明显卡顿。

---

### 3.2 极简信息设计（MI）

> 用户原话：「界面中很多地方要求极简处理，至少不能带太多啰嗦的解释，能用浮动提示就不要用占位的界面显示。」以下每条均给出「改前 → 改后」具体文案/交互。

#### MI-01【已更正范围，P1→P2】普通交互态常驻占位提示 pond-hint「轻点水面，投下一点欢喜」+ 安卓 App 主界面底部四层信息堆叠
- **严重级别**：P2（2026-12-18 由 P1 下调：桌面/zen 与壁纸层均隐藏提示与底栏，问题只在普通交互态与安卓 App 主界面）｜ **类别**：极简信息设计 / 前端视觉 ｜ **证据类型**：已验证事实
- **范围更正**：`.zen .ui{opacity:0;pointer-events:none}`（`style.css:57`）与 `.wallpaper .ui,...{display:none!important}`（`style.css:67`）会同时隐藏 `.bottom-ui`（含 `#pond-hint`、`.dock`）与 `.pond-meta`；`#pond-hint` 与 `.pond-meta` 都在 `index.html:73` `<div class="bottom-ui ui">`/`index.html:72` 的 `.ui` 内。因此 zen、桌面/安卓动态壁纸中**看不到** pond-hint 与四层堆叠；它们只存在于网页/Windows 交互窗口普通态与安卓 App 主界面（截图 `phone-feed-v132.jpg` 是安卓 App 主界面，不是壁纸/zen）。
- **证据**：
  - `index.html:74`：`<p class="pond-hint" id="pond-hint">轻点水面，投下一点欢喜</p>`（无首次隐藏逻辑，仅在 `.zen`/`.wallpaper` 时整块隐藏）
  - `app.js:217` `interactHintText()` 返回「轻点水面，投下一点欢喜 / 泛起一圈涟漪」；`app.js:443` 每次切换重写 `#pond-hint`；`app.js:446` 切换时另有 toast 提示（同一信息两处说）
  - 安卓 App 普通态底部堆叠：`index.html:72` `.pond-meta`（鱼数/投喂数）→ `index.html:74` pond-hint → `app.js:334–342` 新建 `#android-time-card`（日期+时间）→ `index.html:75–84` `.dock`；`style.css:171–172` 专门用 calc 把 hint/meta 上移避让时间卡（规则带 `:not(.wallpaper):not(.clock-adjusting)`，壁纸层不受影响）
  - 截图 `docs/screenshots/phone-feed-v132.jpg`（安卓 App 主界面）：底部自上而下「24 尾锦鲤 · 4 尾青鲢」→「轻点水面，投下一点欢喜」→「22:35 12月16日 农历十一月初八」→ dock，四层
- **问题与影响**：pond-hint 是纯教学占位文案，第一次点过水面后再无信息量，却在交互窗口/网页普通态与安卓 App 主界面永久占据 dock 上方黄金位置，与 dock「投喂」按钮、切换 toast 三处重复；安卓 App 主界面底部约占屏幕 1/4，显得拥挤。**不影响桌面/zen 常态**（那里只有精简卡+竖诗），因此严重度下调。
- **修改建议（改前 → 改后）**：
  1. pond-hint：永久显示「轻点水面，投下一点欢喜」→ 仅首次访问显示（localStorage 记 `skypond-hint-seen`），首次点击水面后淡出并永久移除；老用户直接不显示。
  2. 观鱼态：常驻「轻点水面，泛起一圈涟漪」→ 不常驻，切换观鱼时用现有一次 toast「互动方式：观鱼 · 点水只惊不喂」即可。
  3. 安卓 App 主界面底部四层：hint 移除后，把鱼数并入时间卡第二行或长按时间卡显示；底部只留「时间卡 + dock」两层，`style.css:171–172` 的避让 calc 同步简化。安卓动态壁纸/zen 已是「时间卡+竖诗」，保持不变。
- **预估工作量**：S（<2h，含首次标记与安卓布局回归）
- **验收点**：交互窗口/网页/安卓 App 普通态投喂过一次后 pond-hint 不再出现；安卓 App 主界面底部只剩时间卡与 dock；首次访问仍有一次操作引导；zen/壁纸层不受影响。

#### MI-02 设置面板 16 行小说明 + 诗意填充句 + 底部快捷键 footer 常驻
- **严重级别**：P1 ｜ **类别**：极简信息设计 ｜ **证据类型**：已验证事实
- **证据**：
  - `app.js:1111`（`renderSettings` 单行模板）逐项 `<small>`：`切换天气或季节时随机，也可点击左侧诗句或此按钮换一句`、`慢一点，也是一种生活`、`两位慢悠悠的池塘住客`、`在池边石头上横着走，一有动静就钻进水里`、`银鳞结伴，穿梭于锦鲤之间`、`晴日蝶舞，蜻蜓点水，夜里萤火点点`、`在水面认出你的每一位朋友`、`晴有鸟鸣、阴闻布谷、雨落池塘、雪有寒鸦、夏夜虫蛙`、`稀疏几声，不扰清静`、`学习工作时的专注背景音，连续稳定不打扰`、`投喂、吞食与轻点水面的声音`；时间位置：「在池塘画面里直接拖动时间卡片；默认停在 Dock 正上方。拖动后点底部「设为默认」可记住，长按「设为默认」可清除。」
  - 同函数末尾：`<div class="dialog-footer">空格：在池塘中央投喂（先点水面）<br>H：隐藏 / 显示界面 · Esc：退出面板或沉浸模式</div>`（`style.css:4` `.dialog-footer{font-size:10px;color:#99a28f}`）
  - `style.css:3` `.setting-row small{display:block;font-size:10px;margin-top:5px;color:#949c87}`、`.setting-row{padding:17px 0;border-bottom:1px solid #dce0d2}`
  - 截图 `docs/screenshots/settings-v132.jpg`、`docs/screenshots/phone-night-v132.jpg`：每行标题下 1–3 行灰字，面板极长，首屏只能看到约 7 项
- **问题与影响**：16 行设置项几乎每行都挂说明，其中约一半是氛围化/诗意填充，不承载操作后果；设置面板变成帮助文档，认知负担与滚动长度高，直接违背「极简、不要啰嗦解释」。
- **修改建议（原则：操作后果 ≤10 字保留；诗意句删除；长说明进 hover/focus 浮动提示或 ⓘ 弹层）**：
  - 诗句：删整句（「换一句」自解释；「左侧诗句可点」放进诗句区 `title` 或首次 toast）
  - 游动速度 / 小乌龟 / 小螃蟹 / 青鲢鱼 / 蝴蝶与蜻蜓 / 禅意音乐：`small` 全删（行为可见，名字已自解释）
  - 显示锦鲤名字：`在水面认出你的每一位朋友` → `水面显示鱼名`
  - 天气环境音：`晴有鸟鸣、阴闻布谷、雨落池塘、雪有寒鸦、夏夜虫蛙` → `随天气变化`
  - 白噪声：`学习工作时的专注背景音，连续稳定不打扰` → `专注背景音`
  - 互动水声：`投喂、吞食与轻点水面的声音` → `投喂与点击音效`
  - 时间位置：长说明 → `拖动卡片调整位置`，完整手势（「长按设为默认可清除」）放进进入调整模式后的 `flashClockHint` 浮层提示（`app.js:630` 已有）
  - 底部快捷键 footer：删除，快捷键并入 dock 按钮 `title`（见 FR-03）与「?」帮助浮层/关于页；「先点水面」在 FR-03 修复焦点后不再需要
- **预估工作量**：S（<2h，纯文案删减；若做 ⓘ 浮层另加 S）
- **验收点**：设置面板 `small` 文本总量减少 ≥60%，保留项均为操作后果说明；800px 高面板首屏可见 ≥6 个设置项不滚动；设置面板底部无常驻快捷键灰字。

#### MI-03 安卓设置页常驻 330 字锁屏 note、壁纸引擎技术行与 vivo 专属提示
- **严重级别**：P1 ｜ **类别**：极简信息设计 ｜ **证据类型**：已验证事实
- **证据**：
  - `app.js:950`（`lockscreenBlockHtml`）：`<p class="lock-note">部分系统会弹确认框；只改锁屏、不动桌面壁纸。…部分机型（如 vivo）首次设置会连带改动桌面壁纸…若设置后桌面被系统一并改成静态（vivo 相册流程会这样）…</p>`（单段约 330 字）
  - `app.js:1076` + `app.js:226`：`壁纸引擎：running · 1260×2800 · Android 15 · vivo V2309A` 作为 `.wp-engine` 直接展示（截图 `docs/screenshots/wallpapercard-v132.jpg` 可见）
  - `app.js:1078–1080`：`wallpaperCloseNoteText`（`app.js:230`，约 70 字）+ `wp-scope-tip`「在 vivo 预览页选择应用范围时请选「桌面」；选「锁屏与桌面」会把锁屏也换成动态壁纸…」对所有机型常驻
  - `app.js:953` loop 头部 small「导出后可自行在系统壁纸里设为动态锁屏；系统不开放 App 直接设置。视频无声，时长 10 秒，首尾不保证无缝。」；`app.js:958–959` 弹窗内两段 `.loop-warn`
  - 样式：`style.css:18` `.lock-note{font-size:10px;color:#949c87}`、`style.css:25` `.wp-engine`、`style.css:40` `.loop-warn`
  - 截图：`docs/screenshots/lockscreen-v132.jpg`（底部大段灰字被截断）、`wallpapercard-v132.jpg`
- **问题与影响**：典型「把排障手册塞进设置页」。绝大多数用户不需要 vivo 特例、引擎状态和分辨率；常驻长文既违反极简，又把真正的状态行（已启用/未启用）淹没，且 10px 灰字可读性差（见 FR-04）。
- **修改建议（改前 → 改后）**：
  1. 锁屏 note：330 字常驻 → 默认一句「只改锁屏，不动桌面」；其余收进原生 `<details><summary>部分机型异常？</summary>`，内放 3 条短 bullet（① vivo 首次可能连带改桌面，按提示点「恢复桌面动态壁纸」；② 被存到相册时去系统壁纸页选「锁屏」；③ 动态锁屏请用下方 10 秒视频）。
  2. 引擎行：`壁纸引擎：running · 1260×2800 · …` 常驻 → 默认隐藏，收进「诊断信息」折叠区（或长按状态行展开）。
  3. `wp-scope-tip`：对所有机型常驻 → 仅在 `PondHost.wallpaperStatus()` 上报 vivo/OriginOS 时渲染，或并入折叠说明。
  4. `loop-warn`：长段警告 → 按钮旁一行 `10 秒无声视频 · 需自行设为动态锁屏`，完整说明放「了解详情」折叠。
- **预估工作量**：M（半天，含折叠组件与条件渲染、截图回归）
- **验收点**：安卓设置面板首屏（不滚动）不出现超过 2 行的灰色说明；长文均在折叠区；非 vivo 设备看不到 vivo 专属提示；引擎技术行默认不可见。

#### MI-04 三面板 description 与「苗期 7 天成年」四处重复
- **严重级别**：P2 ｜ **类别**：极简信息设计 ｜ **证据类型**：已验证事实
- **证据**：
  - `app.js:824`（renderFish）：`<p class="description">为你的池塘添一尾锦鲤。新鱼以苗期入水，连着喂它 ${GROW_DAYS} 天就会长大；池塘满了会先在岸边排队。</p>`；同模板 form-actions：`画好、起名，一按就下水 · 苗期 ${GROW_DAYS} 天成年`
  - `app.js:832` 成功 toast 再写「连着喂它 ${GROW_DAYS} 天就长大了」；`app.js:833` 每张鱼卡 `苗期 · 已喂 ${st.days}/${GROW_DAYS} 天`；`core.js:28` `const GROW_DAYS = 7`
  - `app.js:852`（renderWeather）：`<p class="description">四时流转：换个季节，换段日光，或者让夜色落下。</p>`
  - `app.js:1111`（renderSettings）：`<p class="description">将这半亩方塘，变成你独有的天光云影。</p>`
  - `style.css:3` `.description{font-size:11px;line-height:1.9;color:#85917e}`；截图 `docs/screenshots/koi-varieties-v132.jpg` 顶部 description 与底部「苗期 7 天成年」同屏
- **问题与影响**：三个面板标题下各有一句不承载操作的诗意 description，占纵向空间；鱼面板的「7 天成年」在 description、表单小字、成功 toast、鱼卡 stage 四处重复，典型冗余。
- **修改建议（改前 → 改后）**：鱼面板 description 整段删除；「7 天成年」只保留在鱼卡 `苗期 · 已喂 x/7 天` 与首次入池 toast；表单小字改 `画好、起名，放入池塘`；四时/设置面板 description 删除（分组标题已自解释）。若坚持保留氛围句，最多保留鱼面板一行 ≤12 字并加深颜色至 ≥4.5:1。
- **预估工作量**：S（<2h）
- **验收点**：三个面板打开后标题下直接是控件/卡片；同一面板内「7 天」只出现一次（鱼卡进度）。

#### MI-05【已更正范围，P1→P2】交互窗口/网页普通态三处诗句/寄语并存（桌面/zen 2 处、安卓 1 处）
- **严重级别**：P2（2026-12-18 由 P1 下调：桌面/zen 每日寄语已自动隐藏，只剩两处）｜ **类别**：极简信息设计 ｜ **证据类型**：已验证事实
- **范围更正**：`style.css:110` `.wallpaper .wf-gear,.wallpaper #solar-term,.wallpaper .daily-quote,.zen .wf-gear,.zen #solar-term,.zen .daily-quote{display:none}` 隐藏了每日寄语；`style.css:146–147` 又让安卓把整个 `.weather-float` 隐藏（每日寄语与卡脚注脚都在其中）。因此：**桌面/zen/壁纸 = 2 处**（右侧竖排对联 + 卡脚注脚 `#weather-note`）；**安卓 App/壁纸 = 1 处**（仅竖排对联）；**3 处并存只发生在交互窗口/网页的普通态**（完整 `.weather-float` 可见时）。
- **证据**：
  - `index.html:71` 竖排对联 `.verse`（`app.js:490–497` 填充）——桌面/zen/壁纸、安卓均可见
  - `index.html:65` 每日寄语 `#daily-quote`（`app.js:500–507`；`now.js:38–42` DAILY_QUOTES 12 句）——仅普通交互态可见
  - `index.html:68` 卡脚诗句 `#weather-note.wf-verse`（`app.js:516` 由 `moodLine()` 填充；`app.js:751–761` 按天气/昼夜返回「水光潋滟晴方好」「夜雨敲荷，一池清响」等）——交互窗口/网页普通态与 zen 精简卡可见；安卓隐藏
  - `style.css:102` `.wf-verse{font-size:10px;...color:#5a6f5c}`、`style.css:72` `.daily-quote{...font-size:9.5px}`、`style.css:3` `.verse>span{...font-size:16px;letter-spacing:8px}`
- **问题与影响**：三处同质诗句只在交互窗口/网页普通态互相抢注意力；桌面/zen 的两处（竖排联 + 卡脚注脚）是产品既定形态，安卓的一处更是已极简。因此问题从"桌面通病"收窄为"普通态未与桌面形态对齐"，影响下降一级。
- **修改建议（改前 → 改后）**：① 桌面/zen 保持现状（精简卡脚注脚 + 竖排联），不改两处构成；② 普通态与桌面统一：让每日寄语在普通态也默认隐藏，或把"每日寄语/应景注脚"合并为卡片底部同一位置、点击在两者之间切换（同一时刻只显示一句）；③ 不建议删除 `#weather-note`——它在桌面/zen 精简卡内，是当前桌面诗意的一部分，删它等于改桌面设计，如需再减请单独评估。
- **预估工作量**：S（<2h）
- **验收点**：交互窗口/网页普通态同屏诗句类文本 ≤2 处（与桌面/zen 一致）；桌面/zen 保持 2 处不增；安卓保持 1 处（竖排联）。

#### MI-06 四时面板 weather-info 灰盒与 now-card 内状态三重重复（仅四时面板打开态）
- **严重级别**：P1（2026-12-18 复核：仅存在于「四时」面板 dialog 内，与桌面/zen 常态无关；面板正是用户调整四时的地方，问题成立，维持 P1）｜ **类别**：极简信息设计 ｜ **证据类型**：已验证事实
- **证据**：
  - `app.js:849`：now-card 内已有 `#now-line`（「12月2日 · 11:33 · 未选城市」）、`#now-set`（`手动调节，四时随心`）、城市行 `<strong id="now-city-name">未选城市</strong>`
  - `app.js:852`：面板底部 `<div class="weather-info" id="weather-info"></div>`；`app.js:874–881` `updateWeatherInfo()` 无城市时写「手动四时。选一个城市，或打开「此刻此地」，池塘就会按当地的季节与时间自己走。」；有城市时拼接 `城市 · 温度 · 风速 · UTC偏移 · 正在跟随实时天气/未开启跟随 · 快照时间`
  - 另有 `app.js:852` 底部两段常驻说明：「城市查询仅发送城市名称：中国城市用内置坐标表离线匹配，境外城市才联网。天气与日出日落使用所选城市坐标，数据由 Open-Meteo 提供，无需 API 密钥。」
  - `style.css:3` `.weather-info{padding:14px;background:#e7ebde;border-radius:9px;font-size:11px;...}`；截图 `docs/screenshots/phone-panel-v132.jpg` 底部灰盒与卡内绿条「手动调节，四时随心」同屏
- **问题与影响**（仅「四时」面板 dialog 打开时出现，桌面/zen/壁纸不显示）：「当前手动/跟随、在哪个城市」在一个面板内出现三次；灰盒又解释一遍操作路径；隐私/数据源两段常驻长文让四时面板尾部沦为说明书。
- **修改建议（改前 → 改后）**：① 删除 `#weather-info` 整块及 `updateWeatherInfo()` 调用，状态由 `#now-set` 一行承担（如 `手动调节 · 未选城市` / `跟随 · 北京 · 12°C`）；② UTC 偏移、快照时间、风速等技术字段改城市行 `title` 悬浮提示或 `<details>数据详情</details>`；③ 两段隐私/数据源说明收进 `<details><summary>数据与隐私</summary>` 或链接到 `about/index.html`，常驻只留一行 `天气数据由 Open-Meteo 提供`。
- **预估工作量**：S（<2h）
- **验收点**：四时面板不再出现独立灰底信息盒；同一状态在 now-card 内只出现一次；技术字段可悬浮/折叠查看。

#### MI-07【已注明范围，级别不变】全大写英文 eyebrow / 品牌副标题 4 处（普通交互态与面板内；桌面/zen 不可见）
- **严重级别**：P2（2026-12-18 复核：桌面/zen 与壁纸层隐藏 `.masthead`，看不到品牌英文副标题；受影响的是交互窗口/网页/安卓 App 普通态与三个面板）｜ **类别**：极简信息设计 / 视觉 ｜ **证据类型**：已验证事实（位置字号）+ 审美主观建议
- **证据**：
  - `index.html:52`：`<p class="brand-tagline"><span>A SKY POND,</span><span>PEACE OF MIND</span></p>`（`style.css:3` 8px/字距 2.4px；`style.css:59` 手机 6px）——位于 `.masthead.ui`，`.zen .ui` 与 `.wallpaper .ui` 下不可见；截图 `phone-feed-v132.jpg` 是安卓 App 主界面
  - `index.html:98`：`<span class="eyebrow" id="panel-eyebrow">MY LITTLE POND</span>`；`app.js:822` 覆盖为 `MEET YOUR LITTLE FRIENDS` / `FOUR SEASONS, ONE POND` / `MAKE YOURSELF AT HOME`（仅面板打开态）
  - `app.js:849`：`<div class="now-title">此刻此地<span>HERE AND NOW</span></div>`（`style.css:4` 8px `#a2a894`，对比 2.36:1；仅四时面板打开态）
  - 截图：`phone-feed-v132.jpg`（安卓 App 主界面）、`brandcard-v132.jpg`（品牌卡近景）、`koi-varieties-v132.jpg`、`now-panel-v132.jpg`（面板）
- **问题与影响**：英文小字承担的是装饰性「高级感」，但 8px + 2.45:1 既不可读也不传达信息；中文标题已完整表达，英文副标题属于冗余层级，还让普通态品牌卡与面板头部显得拥挤、偏海外 SaaS 模板。**桌面/zen 只剩精简卡+竖诗，不显示这些英文标签。**
- **修改建议（改前 → 改后）**：品牌卡英文两行删除（h1「半亩方塘」+ 印章已足够；若保留品牌调性只留一处并 9–10px、对比 ≥4.5:1）；三面板 eyebrow 删除（`app.js:822` 同步清理，h2 中文标题 + 关闭按钮已构成头部）；「此刻此地」下的 `HERE AND NOW` 删除。
- **预估工作量**：S（<2h）
- **验收点**：主界面与三个面板不再出现英文装饰小字（或品牌卡仅保留一处且清晰可读）。

---

### 3.3 唯美中国风审美（AE）

> 艺术诊断：池塘本体（AI 工笔底图 + WebGL 折射/月相/雨雾 + 逐像素鳞片的程序锦鲤 + 朱红双鲤太极印 + 竖排诗句）已经有「江南园林一池」的底子；**桌面/zen 常态只保留「精简信息卡 + 竖排诗」，克制且方向正确**；但交互窗口/网页/安卓 App 的普通态与设置面板仍是一套成熟的现代 SaaS 玻璃拟态后台，且桌面那张精简卡用的也是同一套玻璃材质与小字。差距不在美术素材，而在 **UI 语言收敛 + 普通态信息做减法 + 令牌统一**。

#### AE-01【已更正：P0→P2】普通交互界面同屏六层 + 完整卡七组信息（仅限交互窗口/网页/安卓 App 普通态；桌面/zen 不成立）
- **严重级别**：P2（2026-12-18 由 P0 下调）｜ **类别**：留白与信息密度 ｜ **证据类型**：已验证事实 + 审美主观建议
- **更正说明**：原判断「桌面同屏六层 / 默认首屏」错误。**桌面实际显示的是 zen/壁纸形态**：`.zen .ui{opacity:0;pointer-events:none}` 隐藏品牌卡、统计、底栏与教学提示（`style.css:57`），`.zen .weather-float{opacity:1;pointer-events:none}`、`.zen #verse{opacity:1!important;pointer-events:none}` 只保留精简卡与竖排诗（`style.css:113,116`）；桌面/zen 还通过 `style.css:110` 隐藏齿轮、节气、每日寄语；壁纸层 `style.css:67` 再把 `.ui`、退出按钮、toast 全部隐藏。桌面常态固定元素只有 **2 项**：精简信息卡 + 竖排诗（zen 会话另加一个「退出沉浸」按钮）。六层与完整卡七组信息只出现在**未进入 zen 的交互窗口/网页普通态** 与**安卓 App 主界面**。
- **证据**（范围＝交互窗口/网页普通态与安卓 App 主界面）：
  - `index.html:50–74` 普通态同时存在：`.masthead`（品牌卡）、完整 `.weather-float`（`.wf-main` 含 `#clock`/`#calendar`/`#lunar`/`#solar-term`/天气图标+温度/`#wf-gear`，外加 `.daily-quote` 寄语与 `.wf-foot` 位置/`#weather-note` 脚注）、`.verse`、`.pond-meta`、`.bottom-ui`（`.pond-hint` + `.dock`）共 6 层；`style.css:57` 只有 `.zen` 才隐藏这些 `.ui`
  - 默认设置 `app.js:278` `weatherFloat:true`（`app.js:518` 显隐仅由该开关决定）→ 普通态完整卡默认展开
  - 安卓 App 普通态：`style.css:146–147` 隐藏 `.weather-float`，但 `app.js:331–343` 新建 `#android-time-card`（非 `.ui`，含时间/日期/农历）且保留 `.masthead`、`.verse`、`.pond-meta`、`.bottom-ui`，仍是 6 层；截图 `docs/screenshots/phone-feed-v132.jpg` 即此「安卓 App 主界面」（有 dock，非壁纸/zen）
  - 桌面/zen 对照：`style.css:109–116` 精简形态规则与注释；`style.css:67` 壁纸层隐藏 `.ui`/`.zen-exit`/`#toast`；`style.css:149` `#android-time-card` 在安卓壁纸/zen 下保留；`app.js:1118` `setZen()` 只切换 `body.zen` 与退出按钮
- **问题与影响**：桌面/zen 只有精简卡与竖诗，已经克制，不是「仪表盘」；问题局限于**普通交互态的第一眼**：网页/Windows 交互窗口打开时或安卓 App 主界面，仍是 6 层浮动 + 完整卡（含齿轮、节气、每日寄语等 10 项），视觉重心从池塘转向信息面板，与桌面/zen 的克制感不一致。因不影响桌面壁纸常态，从 P0 下调为 P2。
- **修改建议（只改普通态，不碰桌面/zen）**：
  1. 普通态默认向 zen 看齐：保留精简卡（或首次点击/悬停展开完整卡内容）、竖排诗、dock，以及合并成一行的统计/提示；
  2. 完整卡中的齿轮/节气/每日寄语作为「展开更多」；或普通态无操作 8 秒自动淡出品牌卡/统计/提示（`body.idle`），只留精简卡+诗+dock；
  3. 安卓 App 主界面保持时间卡+竖诗+dock，把统计与提示合并到一行并默认 4 秒淡出；
  4. 不要改动 zen/桌面壁纸现有的「精简卡 + 竖排诗」两元素构成（包括不要删 `#weather-note`）。
- **预估工作量**：M（状态机 + 少量 CSS，需同步 `tests/ui.test.cjs`）
- **验收点**：桌面/zen 常态保持 2 个固定文本元素（精简卡 + 竖排诗；zen 另加退出按钮）；交互窗口/网页/安卓 App 普通态默认同屏 ≤4 层，无操作 8s 后收敛到接近 zen 的形态；不再出现 6 层同时抢占。

#### AE-02 设计令牌形同虚设：7 个变量仅声明处使用，165 个散落色值，两套令牌并存
- **严重级别**：P1 ｜ **类别**：配色 / 可维护性 ｜ **证据类型**：已验证事实
- **证据**：
  - `style.css:2`：`:root{...--paper:#f6f4e8;--ink:#344b40;--muted:#879184;--line:#d9ddcd;--accent:#577363;--rust:#ac634b;--brand-font:"SkyPond Serif",...}`；全文件 `--paper/--muted/--line/--accent/--rust` 各仅出现 1 次（即声明本身），`--ink` 2 次，`--brand-font` 7 次；`--accent` 从未被引用，而 `style.css:3` 焦点环仍硬编码 `outline:2px solid #577363`
  - `style.css:3` 单个物理行 85 个 hex；全文件去重十六进制色值 **165 个**
  - 应用与官网两套令牌：`pages.css:1–8` `--paper:#f3f1e9;--ink:#2f3a34;--moss:#738c7c` 与 `style.css:2` 的 `#f6f4e8/#344b40/#577363` 全不一致
  - `index.html:6` `theme-color:#738c7c`、`manifest.json:11` `"theme_color":"#738c7c"`，而 `style.css:3` body 背景 `#748d79`，三者差一个色阶
  - 同一选择器两轮覆写：`.masthead` 基础定义 `style.css:3`、玻璃卡样式 `style.css:58`；`.verse` 颜色 `style.css:3` 为 `#2f5546b3`，`style.css:58` 又覆盖为 `#f6f4dbd9`
- **问题与影响**：改一个主色要全局搜替换，后续任何审美迭代成本高、易漏；应用内与官网/下载页像两个产品；地址栏色、body 底色、主色不统一，细节显「糙」。
- **修改建议**：按本节末「设计令牌统一方案」落地，UI 色值 100% 走变量（鱼色板 `core.js:3–10` 属美术数据可保留）；`style.css` 与 `pages.css` 共用同一套 tokens（抽 `assets/tokens.css` 或在两边 `:root` 对齐）；body 背景、`theme-color`、manifest 统一；合并 `.masthead/.verse` 重复定义。
- **预估工作量**：M
- **验收点**：`style.css` 中 UI 色值全部 `var(--*)`（鱼/印章/素材色除外）；`pages.css` 与应用同令牌；`theme-color` 与 body 背景同色；无同一选择器两轮覆盖。

#### AE-03 夜间信息卡是「亮灰块 + 浅字」，对比不足且破坏夜色
- **严重级别**：P1 ｜ **类别**：配色 ｜ **证据类型**：已验证事实（CSS 色值与 alpha 合成计算）；实际渲染对比需运行取色
- **证据**：
  - `style.css:103`：`.night .weather-float{background:#d9e2daa6;border-color:#ffffff3d;color:#e2eadb}`；`style.css:104–108` 时钟/日期/温度/脚注文字均为 `#e8f0e1/#dde7d6` 浅字
  - `style.css:158`：安卓时间卡同款 `body.android.night #android-time-card{background:#d9e2daa6;...color:#e2eadb}`
  - 夜间池面：`scene.js:61` 夜间 `tint:[.64,.8,1.14]`、`water:[.2,.3,.36]`；截图 `docs/screenshots/hero-night-v132.jpg` 为黛蓝夜色
  - 静态估算：`#d9e2da` alpha 0.651 叠在暗池底 rgb(42,61,70) 上合成约 rgb(156,168,166)（相对亮度≈0.397），浅字 `#e8f0e1` ≈0.853 → 对比约 **2.10:1**（AA 要求 4.5:1）
- **问题与影响**：65% 不透明的浅灰绿卡悬在深蓝夜池上，像「白天的卡片忘了关灯」，破坏夜的静谧；浅字压在中灰底上可读性差。
- **修改建议**：① 推荐深黛卡：夜间卡底 `rgba(22,38,31,.82)`（`--night:#172820`）+ `1px solid rgba(232,228,210,.18)` + 米白字 `#e8e4d2`、时钟 `#f0ead8`，与 `scene.js:61` 夜调同源；② 若坚持宣纸卡，则夜间改近实色暖纸 `#e7e0cb` + 深墨字 `#2c3d34`；③ `style.css:103–108` 与 `158–161` 两处同步改。
- **预估工作量**：S
- **验收点**：夜间卡文字运行时取色对比 ≥4.5:1；`hero-night` 同屏卡片不发灰发白；日夜切换无跳变；安卓卡同步。

#### AE-04 字体五族混用、字号 21 档、手机英文副标题仅 6px（桌面/zen 精简卡亦受小字号影响）
- **严重级别**：P1（2026-12-18 复核：6px 英文副标题只在普通交互态/安卓 App 品牌卡；但桌面/zen 精简卡仍有 8–10px 小字，级别不变）｜ **类别**：字体排版 ｜ **证据类型**：已验证事实
- **证据**：
  - 字体：`style.css:1` `@font-face SkyPond Serif`（`assets/fonts/skypond-serif.woff2`，24,672 字节子集）；`style.css:2` 正文 `"PingFang SC","Microsoft YaHei",sans-serif`；`style.css:3` 品牌/标题/诗用 `var(--brand-font)`，`h3` 用 `"STKaiti","华文楷体",...`，名次用 `font:italic 20px Georgia` 与 `font:22px Georgia`；`style.css:4` `.now-title` 用 `"STXingkai","华文行楷","STKaiti"...`；`style.css:72`/`:102` 寄语与 `.wf-verse` 用 `"Songti SC","Noto Serif SC",SimSun,serif`
  - 全文件去重字号 21 档：6 / 8 / 8.5 / 9 / 9.5 / 10 / 11 / 12 / 13 / 14 / 15 / 16 / 18 / 21 / 22 / 23 / 24 / 25 / 26 / 27 / 30 px
  - `style.css:59`（≤600px）：`.masthead p{font-size:6px;letter-spacing:1.4px}`；`.dock-button{...font-size:9px}`；`.pond-meta{...font-size:9px}`
  - `style.css:3`：`.masthead h1{font-size:30px;letter-spacing:8px}`、`.masthead p{font-size:8px;letter-spacing:2.4px}`
- **问题与影响**：宋/楷/行楷/Georgia/黑体五族并存，像不同年代 UI 拼贴；6px 英文副标题不可读（仅交互窗口/网页/安卓 App 普通态可见；桌面/zen `.masthead` 隐藏）；但**桌面/zen 精简卡仍直接显示 8–10px 小字**（`#calendar/#lunar` 桌面 10px、移动 ≤600px 8px；`.wf-verse` 桌面 10px、移动 9px；`style.css:117`），字号阶梯碎到 0.5px 一档，层级靠「差 1px」维持，脆弱且不专业。
- **修改建议**：① 三族收敛：`--font-serif`（SkyPond Serif/Noto Serif SC/Songti 栈）专用于品牌名、面板标题、竖排诗、寄语；`--font-kai`（STKaiti/楷体）只用于节气等少量点缀；`--font-sans`（苹方/雅黑/Noto Sans SC）用于控件、数字、辅助说明；② 弃用 STXingkai（仅 `.now-title` 一处）与 Georgia 名次，改 serif + `font-variant-numeric:tabular-nums`；③ 字号收敛为 5 档令牌（见下节），删除 6/8.5/9.5 等碎档；④ 检查 24KB 子集是否覆盖面板标题与 19 联诗句用字，缺字回退会致三端字形不一致（需运行验证）。
- **预估工作量**：M
- **验收点**：全仓 `font-family` 仅 3 个令牌；最小字号 ≥9px；标题/诗句同字体；无 6/8.5/9.5px 碎档；三端标题字形一致。

#### AE-05 玻璃拟态 + 大柔影 + 通用线性图标 + 原生绿勾，SaaS 模板感盖过中国风（桌面/zen 精简卡同材质）
- **严重级别**：P1（2026-12-18 复核：图标/勾选框/dock 属普通态与面板；但桌面/zen 唯一信息卡即这套玻璃材质，级别不变）｜ **类别**：意象装饰 / 配色 ｜ **证据类型**：已验证事实 + 审美主观建议
- **证据**：
  - 材质：`backdrop-filter` 全文件 12 处声明（`style.css:3` 3 处、`:36` 1 处、`:58` 1 处、`:89` 1 处、`:151` 2 处等）；`style.css:3` `.dock{...border-radius:14px;...backdrop-filter:blur(10px);box-shadow:0 8px 32px #23463524,...}`；`dialog{border-radius:20px;box-shadow:0 30px 100px #162b3240}`；`style.css:58` `.masthead{...background:#eef1df85;border-radius:10px;backdrop-filter:blur(12px)}`；圆角值 16 种（50%、2/3/4/6/7/8/9/10/11/12/13/14/18/20/999px）
  - 图标：`style.css:3` `svg{...fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}`，路径见 `app.js:5–20`；截图 `phone-feed-v132.jpg` dock 中 sliders 图标在 18px 下形似汉字「艸/卅」；`now-panel-v132.jpg` 天气四格为标准线性图标
  - 勾选：`style.css:3` `input[type=checkbox]{accent-color:#657f65;width:17px;height:17px}`（`settings-v132.jpg` 中绿色方块白 ✓）；`style.css:49` 另有 `accent-color:#526e5e`
  - 截图：`settings-v132.jpg`、`phone-panel-v132.jpg`、`now-panel-v132.jpg` 的面板头部「FOUR SEASONS, ONE POND」+ 绿色胶囊选中态
- **问题与影响**：半透明奶白 + 10–12px 模糊 + 大柔影是 2020 年代 Web 玻璃拟态模板，叠在绿色池塘上像「悬浮的后台卡片」而非宣纸/绢本/木牌；**桌面/zen 虽只剩一张精简卡，但那张卡正是同一套玻璃材质与 14px 圆角**（`style.css:89/149`），而普通态的品牌卡、dock、通用线条图标与面板里的原生绿勾又共同构成「现代效率工具」观感，中国风只剩印章与诗两个符号撑不起整体气质。
- **修改建议**：
  1. 静态信息卡（masthead / weather-float / android-time-card）改近实色宣纸底 `rgba(244,241,228,.94)` + `1px solid rgba(52,75,64,.14)`，去掉 backdrop-filter 或降到 `blur(6px)`；
  2. 阴影收敛两档：卡片 `0 2px 14px rgba(28,46,37,.14)`、弹层 `0 16px 56px rgba(18,32,26,.34)`；圆角收敛 4 种：卡片 10px、控件 8px、dock 12px、圆形 50%（dialog 20→12px，更像装裱画框）；
  3. 勾选控件印章化：选中朱红 `#a8472f` 或墨绿实底 + 白勾/圆点，未选 1px 墨色描边 + 3px 圆角，替代原生 `accent-color` 绿勾；
  4. dock 主操作（投喂/我的锦鲤/四时）改汉字印章式按钮（如 36px 墨色圆角方块内白字「投喂」），图标仅保留次要按钮；若保留图标，线宽 1.25px、端点方角，重画 sliders，消除误读。
- **预估工作量**：M
- **验收点**：卡片在池塘上呈哑光纸感而非玻璃感；圆角 ≤4 种、阴影 ≤2 档；界面无原生绿勾与 8px 英文标签；dock 截图图标无被误读为汉字。

#### AE-06 时钟 3D 翻牌机械感，与「静、淡、慢」冲突
- **严重级别**：P2 ｜ **类别**：动效气质 ｜ **证据类型**：已验证事实 + 审美主观建议
- **证据**：
  - `style.css:68`：`#clock{...perspective:200px}.fc-d{...transform-origin:50% 58%;will-change:transform}`，`@keyframes fcFlip{0%{transform:rotateX(0);...}42%{transform:rotateX(-80deg) scaleY(.92);...}50%{transform:rotateX(84deg)...}100%{transform:rotateX(0)...}}`，`.34s cubic-bezier(.32,.06,.3,1)`；`app.js:765–773` 每分钟触发，145ms 换字、360ms 收尾
  - 寄语：`style.css:74–75` `.daily-quote.flip{animation:quoteFlip .36s ease}`，`translateY(2px)` 位移
- **问题与影响**：rotateX 3D 翻牌是机械翻页钟/仪表盘语言，每分钟一次的跳动在壁纸场景是持续视觉干扰；东方审美里的时间感应是「静水流深」，不是机械翻页；寄语 0.36s 位移偏快偏脆。
- **修改建议**：分钟变化改 0.6s 淡入 + 2–3px 上移（`opacity:.35→1`、`translateY(3px)→0`、`cubic-bezier(.22,.61,.36,1)`），或只做数字位 0.4s 透明度交叉；寄语放慢到 0.7s、位移 4px、同一缓动；保留并扩展 reduced-motion 兜底（FR-02）。
- **预估工作量**：S
- **验收点**：分钟跳变无 rotateX/scaleY；动效时长 ≥0.5s 且无弹跳；reduced-motion 下完全静止。

#### AE-07 竖排诗是灵魂符号，却常驻桌面/zen 鱼群主区与鱼重叠，移动端朱印消失（范围核对：仍成立）
- **严重级别**：P2（2026-12-18 复核：竖排诗是桌面/zen/壁纸仅有的两个固定元素之一，本条不是误判，保持 P2）｜ **类别**：意象装饰 / 留白 ｜ **证据类型**：已验证事实（布局）+ 审美主观建议（构图）
- **范围核对**：`.verse` 虽带 `.ui` 类，但 `style.css:115–116` 分别给 `.wallpaper #verse` 与 `.zen #verse` 设了 `opacity:1!important`/`display:flex!important`，所以它在**桌面壁纸、zen、安卓壁纸、普通交互态全都可见**；桌面/zen 除了精简信息卡就只有它。移动端（≤600px）`.verse i{display:none}`（`style.css:59`）在所有状态都生效。
- **证据**：
  - `index.html:71` `<div class="verse ui" id="verse" role="button" tabindex="0"...><span></span><span></span><i>半 亩</i></div>`
  - `style.css:3` `.verse{position:absolute;top:38%;right:calc(40px + var(--safe-right,0px));...}`、`.verse>span{writing-mode:vertical-rl;font-family:var(--brand-font);font-size:16px;letter-spacing:8px}`、`.verse i{...font-size:9px;color:#935f4c;border:1px solid #935f4c88;padding:5px 3px;...}`；`style.css:58` 覆盖为浅色 `.verse{color:#f6f4dbd9}`
  - `style.css:59`（≤600px）：`.verse{top:34%;right:22px}.verse>span{font-size:13px;letter-spacing:6px}.verse i{display:none}`——移动端朱印被隐藏
  - `style.css:115–116` 桌面壁纸/zen 强制显示；`app.js:490–497` `renderVerse()` 只加 `.show`，全仓无移除逻辑，诗句加载后常驻
  - 截图 `docs/screenshots/brandcard-v132.jpg`：右侧竖诗「鸟鸣池畔树／鱼戏莲叶间」与一尾红白锦鲤同一区域重叠，仅靠文字阴影区分；`phone-feed-v132.jpg`（安卓 App 主界面）诗句同样压在鱼群通道上；桌面/zen 无带精简卡的截图，需补拍确认
- **问题与影响**：竖排诗 + 朱印是全产品最有中国风的符号，也是桌面/zen 仅有的两样内容之一，却在鱼群游动主区域、无衬底，鱼游过即破坏阅读；字号偏小（移动 13px）；移动端把落款朱印隐藏，少了「钤印」这一关键仪式感。由于它占桌面视觉一半，这条比原以为的更直接关系桌面观感。
- **修改建议**：① 默认 `opacity:.5`，加极轻竖向渐变衬底或 1px 竖排描边，鼠标静止 3s/触摸暂停时升至 1，鱼群活跃时保持低透明；② 桌面从右侧鱼群通道移到左侧留白区（如 `left:44px;top:30%`）或固定精简卡下方右侧，避免与卡重叠（桌面上没有 dock，无需为 dock 让位）；③ 移动端恢复 `<i>`，改 18–20px 见方实心朱红小印（白字「半亩」）；④ 字号桌面 18–20px、移动 14–15px，字距 6–8px。
- **预估工作量**：S/M
- **验收点**：任意状态截图中诗句不与鱼身重叠到难辨；移动端（含安卓壁纸/zen）可见朱印；无操作时低干扰、悬停/暂停时清晰。

#### AE-08【已更正范围，P2 不变】安卓 App 普通主界面：时间卡与品牌卡割裂、顶部 168px 死区、底部四层堆叠
- **严重级别**：P2（2026-12-18 复核：仅适用于安卓 App 普通主界面；安卓 App zen 与安卓动态壁纸均为「时间卡 + 竖诗」2 项，不含 masthead/dock/统计/提示）｜ **类别**：多端融合 ｜ **证据类型**：已验证事实（CSS/JS 结构）；真机碰撞需运行验证
- **范围核对**：`style.css:146–147` 对安卓隐藏 `.weather-float`；`style.css:57/67` 与 `.ui` 规则在 zen/壁纸下隐藏 `.masthead`、`.pond-meta`、`.bottom-ui`、`.zen-exit`。因此「品牌卡中上部 + 时间卡底部 + dock 再压底」的三段式、168px 顶部死区与底部四层只存在于**安卓 App 普通主界面**（截图 `phone-feed-v132.jpg`）；安卓 App 进 zen 或设为动态壁纸后只剩 `#android-time-card`（时间/日期/农历）+ 竖排诗（+ zen 的退出按钮），已经足够克制。
- **证据**：
  - `style.css:146–147`：`body.android .weather-float,body.android.wallpaper .weather-float{display:none!important}`——安卓隐藏右上信息卡；`app.js:331–343` 安卓端把 `#clock/#calendar/#lunar` 移入新建 `#android-time-card`
  - `style.css:149–152` 新卡与 `style.css:89` 右上卡同材质（`background:#eef1dfc4;border-radius:14px;backdrop-filter:blur(10px)`）
  - `style.css:59`：≤1000px `.masthead{top:calc(172px...)}`、≤600px `.masthead{top:calc(168px...)}`（`.masthead` 在壁纸/zen 下隐藏，死区仅普通主界面存在）；`style.css:164` 安卓卡默认 `left:50%;bottom:var(--clock-bottom);transform:translateX(-50%)`；`style.css:171–172` 避让规则带 `:not(.wallpaper):not(.clock-adjusting)`，只为普通主界面把 `.pond-hint/.pond-meta` 上移
  - 截图 `docs/screenshots/phone-feed-v132.jpg`（安卓 App 普通主界面）：顶部 0–约 360px 只有池塘，品牌卡悬在画面约 26% 高度；底部依次统计行、提示语、时间卡、dock 四层
- **问题与影响**：仅安卓 App 普通主界面：隐藏右上卡后另造底部时间卡，形成「品牌卡中上部、时间卡底部、dock 再压底」的三段式纵向节奏；masthead 168px 的顶部留白没有元素填充，形成死区；底部四层靠 calc 避让维持，拥挤且脆弱。桌面/zen 与安卓动态壁纸不受影响，故仅修普通主界面即可。
- **修改建议**：① 安卓 App 普通主界面：把时间+农历并入顶部品牌卡（masthead 内加一行小字），底部只留 dock；`#android-time-card` 保留拖动能力但默认位改到顶部与 masthead 同区（`top:20px`），masthead 移动端 `top` 从 168px 降到 24–32px；② 统计/提示合并一行、默认 4 秒淡出（与 AE-01/MI-01 统一）；③ 三端精简卡统一圆角/描边/阴影令牌（AE-05）；④ **不要改动**安卓动态壁纸与 zen 的「时间卡+竖诗」布局；改动涉及 `tests/clock-position.test.cjs` 与拖拽逻辑，需同步更新测试。
- **预估工作量**：M/L
- **验收点**：安卓 App 普通主界面无 168px 死区、底部 ≤3 层；安卓动态壁纸/App zen 维持「时间卡+竖诗」（zen 另加退出按钮）不回归；拖动/24px 吸附/长按设默认通过测试。

#### AE-09 昼夜/天气两套色调实现 + UI 近似绿 8 个 + 锁屏写实摄影风不统一
- **严重级别**：P2 ｜ **类别**：配色 / 多端融合 ｜ **证据类型**：已验证事实；回退一致性需运行验证
- **证据**：
  - 非 GL 回退滤镜：`style.css:57` `.snow .pond-bed{filter:saturate(.35) brightness(1.04)}`、`.rain .pond-bed{filter:saturate(.53) brightness(.78)}`、`.cloudy .pond-bed{filter:saturate(.58) brightness(.88)}`、`.night .pond-bed{filter:saturate(.6) brightness(.43)}`、`.night .water-tint{background:#123a684f}`；但 `style.css:3` `.gl .pond-bed,.gl .water-tint,.gl .vignette{display:none}`——GL 模式下这些滤镜不生效，实际色调由 `scene.js:37–40` LOOKS、`scene.js:61` 夜间 `tint:[.64,.8,1.14]`/`water:[.2,.3,.36]`、`gl.js:232` `night += vec3(.55,.66,.9)*...` 决定
  - UI 近似绿至少 8 个：`#577363`（`style.css:2`）、`#526e5e`（primary）、`#58715c`（dock active）、`#657f65`（accent-color）、`#6f8669`（selected 边框）、`#5a725e`（secondary）、`#3d5a4c`（primary hover）、`#466241`（selected 文字）；底图主色 `#8fa791` 偏玉绿，与 UI 灰绿不同调
  - 锁屏：`assets/lockscreen/day.webp`、`night.webp` 为写实摄影风池塘（真实质感锦鲤、紫色鸢尾、石岸），与 App 内程序锦鲤（`art.js:79–206`）及 GL 月（`gl.js:207–233`）风格不统一；`docs/release-notes-1.3.2.md:42` 仅记录 vivo V2309A 一台真机验证；`docs/screenshots/lockscreen-v132.jpg` 面板内预览带选中勾（`style.css:14`）
- **问题与影响**：两套昼夜实现并存，无 WebGL 回退与 GL 观感可能不一致；UI 绿色散落使按钮/选中态/滑块/链接各绿各的；底图玉绿与 UI 灰绿有色温差，卡片浮在池上「贴不进去」；锁屏与桌面壁纸切换时画风断裂，顶部安全区仅在单机型验证。
- **修改建议**：① 以 `scene.js` LOOKS 为唯一色调源，CSS filter 仅作无 GL 回退并向 LOOKS 对齐；② UI 绿收敛 `--moss/--moss-deep/--moss-soft` 三档，所有选中/滑块/勾选/按钮共用；③ 夜间蓝调控制在黛青系（`--night:#172820`），复核 `gl.js:232` 蓝紫倾向；④ 锁屏二选一：明确「写实摄影风」差异化并在面板注明，或用同一套 pond 底图 + 程序鱼重绘锁屏；顶部安全区按主流安卓锁屏时钟高度复核，必要时提供留白微调。
- **预估工作量**：M
- **验收点**：grep 无散落近似绿；GL 与回退模式同天气截图色调一致；锁屏与 App 画风统一或有明确说明；≥3 款机型锁屏时钟不压主体。

#### AE-10【已拆分范围，P2 不变】桌面/zen 精简卡小字偏小；交互界面字号层级倒挂（缺桌面/zen 带卡截图）
- **严重级别**：P2（2026-12-18 复核：桌面/zen 实际可见的是精简卡 8–10px 小字与 13–16px 竖诗；dock/meta/品牌大标题等属普通交互态）｜ **类别**：字体排版 ｜ **证据类型**：已验证事实（字号值）；实际可读性需运行验证
- **证据**：
  - **桌面/zen/壁纸精简卡直接可见**：`style.css:3` `#calendar/#lunar{font-size:10px}`、`style.css:102` `.wf-verse{font-size:10px}`；`style.css:117`（≤600px）`#calendar,#lunar{font-size:8px}`、`.wf-foot{font-size:8px}`、`.wf-verse{font-size:9px}`；`style.css:3` `.zen-exit{font-size:11px}`；竖排诗 `.verse>span` 16px（移动 13px）
  - **仅普通交互态/面板**：`style.css:3` `.dock-button{font-size:11px}`、`.pond-meta{font-size:10px}`、`.pond-hint{font-size:11px;letter-spacing:3px}`、`.eyebrow{font-size:8px}`、`.description{font-size:11px}`、`.setting-row{font-size:12px}`；`style.css:72` `.daily-quote{font-size:9.5px}`；`.masthead h1{font-size:30px}`、`h2{font-size:25px}`
  - `docs/screenshots/` 中 `hero-sunny/night/rain-v132.jpg`（2047×1152）为**无 UI 纯池塘**，其余为 630×1400 手机图（App 主界面）或 2160×1350 面板图；**没有桌面/zen 带精简卡的截图**
- **问题与影响**：桌面/zen 精简卡上的日期、农历、卡脚注脚只有 8–10px（手机上 8–9px），挂在 1080p/2K 桌面长时间观看时偏小；普通交互态则存在 30px 品牌标题与 8px 英文 eyebrow 差近 4 倍、辅助字 9–11px 的层级倒挂。两类范围需区分修改。
- **修改建议**：① 桌面临界上调：把精简卡内 `#calendar/#lunar/.wf-verse` 提到 ≥11–12px（移动下 ≥10px），同时调整卡片 padding/宽度避免换行；② 普通交互态：正文/设置行 13px、辅助信息 11.5–12px、eyebrow 10px（或删除）、dock 标签 12–13px；③ `html{font-size:clamp(14px,0.9vw,16px)}` 或 rem 令牌让 2K 自动放大；④ 补拍桌面/zen 精简卡（含竖诗）与交互窗口态两张 1920×1080 截图归档。
- **预估工作量**：S/M
- **验收点**：1920×1080 与 2560×1440 下桌面/zen 精简卡内辅助文字 ≥11px 且不溢出；普通态标题/正文比 ≤2.4、无横向滚动；有桌面/zen 与交互窗口两张截图。

#### 附：设计令牌（Design Tokens）统一方案
> 依据：`style.css:2` 已有 7 个令牌但仅声明处使用；`style.css:3` 单块 85 个 hex、全文件 165 个去重色值；字号 21 档；圆角 16 种；阴影 19 处、模糊 12 处声明。以下可直接作为 `:root` 替换基线，色值从现状收敛，不引入新色相。

**颜色令牌（10 核心 + 2 派生）**

| 令牌 | 建议值 | 收敛的现状值 |
| --- | --- | --- |
| `--paper` | `#f5f1e3` | `#f6f4e8`、`pages.css #f3f1e9`、`#f4f3e6e8`、`#f6f4eaf5`、`#fbfbf1` |
| `--paper-2` | `#ece6d3` | `#e3e9d9`、`#e7ebde`、`#eef1df`、`pages.css #ebe7db` |
| `--ink` | `#2e4036` | `#344b40`、`pages.css #2f3a34`、`#2b493b`、`#3d5a48` |
| `--ink-soft` | `#5d7061` | `#6c7e6a`、`#85917e`、`#6e806a`、`#5a6f5c` |
| `--muted` | `#9aa28e` | `#99a08d`、`#949c87`、`#879184`、`#a3a994` |
| `--line` | `#d7dcc8` | `#d9ddcd`、`#dce0d1`、`#d9dfce` |
| `--moss` | `#577363` | `--accent:#577363`、`#526e5e`、`#58715c`、`#657f65`、`#6f8669` |
| `--moss-deep` | `#3c5748` | `#3d5a4c`、`#2f443c`、`#2c4034` |
| `--cinnabar` | `#a8472f` | `--rust:#ac634b`、`.verse i #935f4c`、`#9a6b45`、印章朱红 |
| `--night` | `#172820` | 替代夜间卡 `#d9e2daa6`，与 `scene.js:61` 夜调同源 |
| `--gold` | `#b08d57` | 名次 `#ac8050`、`#9a6b45`、节气金边 `#d8c39a80` |
| `--on-night` | `#e8e4d2` | 夜间卡文字，替代 `#e8f0e1` |

**字号令牌（5 档）**

| 令牌 | 桌面 | 移动 | 现状 |
| --- | --- | --- | --- |
| `--fs-display` | `clamp(24px,2.2vw,28px)`，字距 .18em | 22px / .14em | `.masthead h1` 30px/8px；移动 24px/5px |
| `--fs-title` | 21px / .12em | 19px | `h2` 25px；移动 23px |
| `--fs-body` | 13px / 行高 1.8 | 12.5px | 设置行 12px、正文 11px |
| `--fs-small` | 11.5px / 1.6 | 10.5px | 日期/统计/dock 9–11px |
| `--fs-micro` | 10px / .12em | 9px | eyebrow 8px、寄语 9.5px、移动 6–8px |

**字体 / 圆角 / 阴影 / 动效令牌**

```css
:root{
  --font-serif:"SkyPond Serif","Noto Serif SC","Source Han Serif SC","Songti SC","STSong",serif;
  --font-kai:"STKaiti","Kaiti SC","华文楷体","楷体",serif;
  --font-sans:"PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif;
  --r-card:10px; --r-control:8px; --r-dock:12px; --r-round:50%;
  --shadow-card:0 2px 14px rgba(28,46,37,.14);
  --shadow-pop:0 16px 56px rgba(18,32,26,.34);
  --ease-zen:cubic-bezier(.22,.61,.36,1);
  --dur-fast:.25s; --dur-med:.5s; --dur-slow:.9s;
}
```

**「做减法」专项清单（5 条）**

| # | 减法动作 | 对应 |
| --- | --- | --- |
| 1 | 普通交互态 6 层 → ≤4 层并 8s 自动收敛；桌面/zen 保持现状 2 层（精简卡+竖诗），不动 | AE-01 |
| 2 | 设置项说明 ≤10 字，长说明进浮层/折叠；隐私与数据源说明移至关于页；机型提示一次性化（仅面板/安卓设置面板） | MI-02 / MI-03 |
| 3 | 安卓 App 普通主界面：时间卡并入顶部品牌卡，底部 ≤3 层，取消 168px 死区；安卓壁纸/App zen 保持「时间卡+竖诗」不动 | AE-08 |
| 4 | 玻璃拟态+大柔影 → 哑光宣纸卡 + 两档阴影；圆角 16→4 种；模糊去掉或降到 6px（桌面精简卡同步改） | AE-05 |
| 5 | 英文全大写 eyebrow 删除/中文化（普通态与面板；桌面/zen 本就不可见）；竖排诗低透明+悬停浮现；移动端朱印恢复 | MI-07 / AE-07 |

---

### 3.4 代码与工程质量（EN）

#### EN-01 安卓壁纸失败兜底引用不存在的 `assets/pond.jpg`，安全网失效
- **严重级别**：P1 ｜ **类别**：发布风险 / 健壮性 ｜ **证据类型**：已验证事实
- **证据**：
  - `android/java/com/skypond/koipond/PondWallpaperService.java:180`：`try (InputStream in = getAssets().open("assets/pond.jpg")) { pond = BitmapFactory.decodeStream(in); } catch (Exception e) { return; }`
  - `assets/` 实测无 `pond.jpg`：仅有 `pond.webp`、`pond.png` 与四季 webp（`Test-Path assets/pond.jpg` = False）
  - `scripts/build-android-linux.sh:22–23` 安卓打包白名单只拷贝 `pond.webp pond-spring/summer/autumn/winter.webp` 与 `pond-data.js`，无任何 jpg 拷贝/转换；构建前 `rm -rf assets`
  - `assets/ARTWORK.md:4` 仍写「运行时使用压缩后的 `assets/pond.jpg`…」，说明 jpg 为旧方案、Java 兜底未同步
  - 调用链：`PondWallpaperService.java:114` 10 秒无帧看门狗 → `showStill`（L170）→ `drawStill`（L176）→ L180 catch 后静默 `return`
- **问题与影响**：虚拟显示/帧桥在部分厂商 ROM 创建失败（这正是兜底存在的原因）时，用户看不到注释承诺的「池塘静态画」，只剩 `PondWeb.java:30` 的纯色底 `0x748d79`——一块灰绿色空屏，且失败无上报。
- **修改建议**：① 直接把 L180 改为已随包的 `assets/pond.webp`（minSdk 24 支持 WebP 解码），或在 `build-android-linux.sh` 生成 jpg 并加入白名单；② 新增静态测试：扫描 `android/java/**/*.java` 中所有 `getAssets().open(...)` 的 `assets/...` 路径，断言文件存在且被构建白名单覆盖；③ `drawStill` 解码失败时 `setStatus(...)` 写一条原因。
- **预估工作量**：S
- **验收点**：兜底图文件在仓库与 APK 内均存在；新增资源引用测试通过；`debug.skypond.still=1` 时显示静态池塘画而非纯色。

#### EN-02 缓存令牌 `?v=130` 与 `sw.js V='130'` 停更两个版本且无门禁；SW 预缓存清单缺 pages.css
- **严重级别**：P1 ｜ **类别**：发布风险 ｜ **证据类型**：已验证事实（git 历史为只读查询；老用户实际缓存时长属机制推断）
- **证据**：
  - `sw.js:4–5`：`const V = '130'; const CACHE = 'skypond-shell-v' + V;`；`sw.js:8–9` CORE 清单 9 个资源全部拼 `?v=' + V`；`index.html:23–35` 全部引用为 `?v=130`，两处数值一致
  - git 历史：`46c5500`（v1.2.6）`V='128'` → `41769d6`（v1.3.0）改为 `V='130'` → `1239816`（v1.3.2，HEAD）仍为 `'130'`——v1.3.1、v1.3.2 改了 `app.js`（+698 行）、`style.css`、图标/印章（提交信息明写「新图标/印章/设置文案」）却未递增 V
  - `scripts/version.mjs:21–30` 的 check 只校验 `package.json`、`SkyPond.csproj <Version>`、`app.manifest assemblyIdentity`，**不校验** `index.html ?v=` 与 `sw.js V`；`tests/` 全目录 grep `v=130` / `V = '130'` / `skypond-shell` 零命中
  - `sw.js:3` 注释自述「每次发版递增 V：生成新缓存名，activate 时自动清掉旧缓存」，实际未执行
  - 缓存头：`_headers:14–15` `/*.js max-age=3600`、`:24–25` `/*.css max-age=3600`、`:30–31` `/assets/*.webp max-age=604800`；`sw.js:36–46` 脚本/样式 network-first，`sw.js:49–55` 图片等 cache-first 且命中后不回头；`sw.js:21–26` activate 仅删除与当前 CACHE 名不同的旧缓存
  - 预缓存清单缺 `/pages.css`，而 `about/index.html:9`、`download/index.html:9`、`privacy/index.html:9`、`changelog/index.html:9` 均引用 `/pages.css`（无 `?v=`）；`pages.yml:28–38` 部署只跑 `npm test + npm run build + wrangler`，不跑 `version.mjs check`
- **问题与影响**：① 发版后 1 小时内，老用户可能因 HTTP `max-age=3600` 拿到旧 `app.js?v=130`/`style.css?v=130`；② 已被 SW 缓存的图片（app-icon、pond-*.webp、seal）在 cache-first 下只要 V 不递增、CACHE 名不轮换，就可能长期不更新——1.3.2 更换的图标/印章老用户可能一直看到旧图；③ `130` 与 `version.json` 的 `1.3.2` 是两套编号，极易误判「已同步」；④ 手工维护点实际三处（index.html 9 个 URL、sw.js V、sw.js CORE 拼串），漏改无报错。
- **修改建议**：① `version.mjs check` 增加断言：解析 `index.html` 所有 `?v=(\d+)` 与 `sw.js` 的 `V='...'` 必须一致，并与 `version.json` 建立明确映射（如 major*100+minor，或独立 `assetVersion` 字段），不一致 exit 1；② 更彻底：构建时由 `version.json` 注入 V，消除手工副本；③ 立即把 V 升到 `132`；④ `docs/maintenance.md` 发版清单补「改了 JS/CSS/图片必须递增 V」与 `pages.yml` 校验；⑤ CORE 补 `/pages.css` 与四个子页（或声明子页不保证离线）；图片策略评估 stale-while-revalidate。
- **预估工作量**：M
- **验收点**：故意把 `sw.js` V 改成 131 时 `version.mjs check` 失败；新增 index↔sw 一致性测试；发版后老缓存刷新可拿到新资源。

#### EN-03 跨窗口/跨进程存档合并为整文档墙钟 rev 的 LWW，并发编辑存在丢失更新窗口
- **严重级别**：P2 ｜ **类别**：状态管理 ｜ **证据类型**：已验证事实（设计缺陷）；精确竞态时序需运行验证
- **证据**：
  - `app.js:350`：`editSignature=()=>JSON.stringify([settings, androidHost?interact:null, simulation.fish.map(...), queue.map(...)])`——签名覆盖整个 settings + 鱼身份/外观 + 队列
  - `app.js:351–352`：`let rev=Number(saved?.rev)||0,editSig=editSignature(); function persist(){const sig=editSignature();if(sig!==editSig)rev=Date.now();...}`——rev 在 500ms 防抖 flush 时才取墙钟时间，不是编辑发生时
  - `app.js:356–366` `applyExternalSave`：`newer=(Number(data.rev)||0)>rev`；newer 时整份 `readSettings` + `simulation.fish.splice(0,...next)` 替换；older 时仅 `for(const src of s.fish){...f.eaten=Math.max(...)}`，远端新增的鱼在 older 分支直接丢弃
  - 双通道同步：Windows `PondApp.cs:193` 起把 JSON 经 `window.__pondSync(...)` 广播给其余视图；Android `PondWeb.java:164–167` 同样广播；各 WebView 共享同一 localStorage，`storage` 事件（`app.js:368`）与 host 广播各走一遍 `applyExternalSave`
- **问题与影响**：两个窗口（Windows 壁纸屏 + 交互窗口，或安卓 App + 壁纸服务）在约 500ms 防抖窗口内分别改不同字段时，后 flush 者 rev 更大但快照可能未含对方修改；对方随后收到 newer 会整份采纳，先发生的那次编辑被覆盖丢失；rev 用本机 `Date.now()`，校时回拨/跨设备会让 `newer` 判定反转；无字段级合并，A 改季节、B 改鱼名本可共存却被整文档覆盖。
- **修改建议**：① rev 改单调计数器（localStorage 内自增，或宿主统一分配），消除墙钟依赖；② 合并粒度下沉：settings 按 key 带各自时间戳/版本做字段级 LWW，fish 按 id 做行级合并（名称/外观/进食数分别处理，eaten 取 max 保留），queue 按 id 合并；③ 或在 persist 前先 `applyExternalSave(localStorage.getItem('skypond-v1'))` 做 read-modify-write 串行化；④ 补双窗口并发测试（jsdom 双实例或 Playwright 双 page），断言并发改不同字段后两者都保留。
- **预估工作量**：M
- **验收点**：并发编辑测试通过；模拟 rev 回拨不发生旧覆盖；155 测试不回归。

#### EN-04 `app.js` 1146 行 / 最长单行 4555 字符，单文件承担十类职责，三面板全为 `innerHTML` 超长模板
- **严重级别**：P2 ｜ **类别**：架构 ｜ **证据类型**：已验证事实
- **证据**：
  - 实测 `app.js` 1146 行、最长行 4555 字符（`style.css` 最长行 9522 字符）；全文件 10 处 `innerHTML`、80 处 `addEventListener`
  - 巨型模板：`app.js:824` `renderFish()` 单行内联整个鱼面板；`app.js:843/849` `renderWeather()`；`app.js:1111` `renderSettings()` 单行包含全部设置项 + 安卓壁纸/互动/锁屏/循环四块条件 HTML
  - 职责清单（同一文件）：设置读写与存档合并（L237–368）、UI 渲染（L824–1111）、安卓时钟拖拽几何与吸附（L33–130、L621–665）、锁屏/循环视频状态机（L945–1045）、天气定位与城市查询（L472–516、L880–940）、`window.pondControl` 宿主接口（L1134–1141）、Wallpaper Engine 属性监听（L1146）、时钟翻页（L805–812）、音频联动（L1127）
  - 顶层直接访问 `document/localStorage/matchMedia`（如 L238、L311、L388），Node 无法整体加载，测试只能正则抽取函数片段（见 EN-06）
- **问题与影响**：超长单行使 review、diff 定位、冲突解决成本极高；模板字符串与事件绑定耦合，`renderSettings()` 每次整体重建 `#panel-content`，外部桥回调 `__pondLockResult`（L1045）也会触发整面板重绘，可能丢失滑块焦点/滚动位置/未提交输入；纯逻辑与 DOM 混杂，无法对 app.js 做真实单元测试，重构缺安全网。
- **修改建议**：① 按域拆 ES module：`settings-store.js`、`sync.js`、`panels/fish.js`、`panels/weather.js`、`panels/settings.js`、`android-clock.js`、`lockscreen-loop.js`、`weather.js`、`host-bridge.js`、`clock.js`，app.js 只做启动装配；② 面板模板改 `<template>` 或小渲染函数，事件委托到 dialog 根节点；③ 用构建脚本合并为单文件保持 WebView2 `file://` 与 SW 兼容（与 EN-02 的版本注入一起做）；④ 每拆一块补行为测试。
- **预估工作量**：L
- **验收点**：app.js 降至 300 行以内；纯逻辑模块可被 Node 直接 import；155+ 测试全绿；三端手工冒烟不回归。

#### EN-05 每帧全量重绘鱼名 labels；安卓壁纸默认 60fps 且 Java 侧每帧 CPU 全屏拷贝
- **严重级别**：P2 ｜ **类别**：性能 ｜ **证据类型**：已验证事实（代码路径）；功耗/帧率需真机验证
- **证据**：
  - `app.js:408–413` `drawLabels()`：每帧 `clearRect` 后对 `simulation.allFish` 逐条 `strokeText + fillText`（最多 60 锦鲤 + 4 青鲢）；`app.js:431` 每帧调用 `drawLabels(); drawPreview(dt);`
  - `app.js:421`：`const frameInterval=1000/Math.min(hostFps,effectiveQuality()==='eco'?30:60)`；`hostFps` 初值 60（`app.js:308`），全仓仅 `app.js:1146` WE `properties.fps` 可改，安卓/Windows 宿主从不设置；`app.js:379` 另有同义 `targetFps()`（重复，见 EN-12）
  - 安卓帧桥：`PondWallpaperService.java:130–134` `ImageReader.newInstance(w,h,RGBA_8888,3,...)` + 独立 `HandlerThread("SkyPondFrames")`；`PondWallpaperService.java:143–156` 每帧 `acquireLatestImage → wrapHardwareBuffer → lockHardwareCanvas → drawBitmap → unlockCanvasAndPost`
- **问题与影响**：安卓桌面壁纸可见时默认 60fps 渲染 WebGL 再叠每帧 CPU 全屏拷贝，壁纸场景 30fps 通常足够，持续高帧率增加耗电与发热；labels 每帧对最多 64 尾鱼做两次文字绘制，低端机与 WebGL 争主线程。
- **修改建议**：① 安卓壁纸模式目标帧率封顶 30（或跟随 quality/夜间节能）；② labels 改离屏 canvas 缓存（鱼位置变化时才重绘）或并入 GL 精灵/纹理；③ 真机用 Android Profiler/电量统计对比 30/60fps 与 direct 路径（`debug.skypond.direct`，`PondWallpaperService.java:97`）；④ 帧桥评估替代方案（ImageReader 直接 Surface 输出等）。
- **预估工作量**：M
- **验收点**：壁纸模式帧率/功耗有前后对比数据；labels 重绘次数下降有计数验证。

#### EN-06 155 个测试全绿，但以源码镜像/正则断言为主，app.js 无真实行为测试；CI 无 lint/覆盖率/资源门禁
- **严重级别**：P2 ｜ **类别**：测试与 CI ｜ **证据类型**：已验证事实
- **证据**：
  - 实测（Node v22.23.2）：`node --test tests/*.test.cjs` → `# tests 155 / # pass 155 / # fail 0`（约 7.1s）；`npm test` 同 155/155；`node scripts/version.mjs check` 通过
  - 测试分层：真实行为测试（`core.test.cjs`/`growth.test.cjs`/`night.test.cjs` require core.js；`city.test.cjs`、`now.test.cjs`/`climate.test.cjs`/`art.test.cjs`/`scene.test.cjs` VM 加载真实文件）；VM 抽取 app.js 纯函数（`clock-position.test.cjs:26` 等正则切函数体）；源码镜像/正则守卫（`ui.test.cjs:45–49` 校验 pondControl 源码字符串；`lockscreen-loop.test.cjs:107–125` 断言 Java 与 JS 同构字符串及构建脚本含拷贝行；`startup-autostart.test.cjs:76–164` 对 C# VM 抽取 + 源码 `includes`）
  - 没有任何测试整体加载 app.js（顶层依赖 document），DOM 事件绑定、面板渲染、桥接、storage 合并时序无行为测试；gl.js 渲染路径、C#/Java 壳无执行测试
  - CI：`ci.yml:16–21` verify 仅 `version.mjs check + npm test + npm run build`；`ci.yml:23–57` packages 跑 `build-windows.sh` 与 `build-android-linux.sh`（`javac -Xlint:all` 但无 `-Werror`，`build-android-linux.sh:43`）；`release.yml:38–57` 同；`package.json:1–13` 无 devDependencies，无 eslint/prettier/覆盖率
  - EN-01 的 pond.jpg、EN-02 的 V 漂移均无测试拦截
- **问题与影响**：测试能防字符串/常量漂移和纯逻辑回归，但绿测试不证明 app.js 重构后 DOM 接线/桥接/状态机仍正确；无 lint 意味着超长单行、未用变量、隐式全局无自动门禁；原生壳回归只能靠人工。
- **修改建议**：① 引入 jsdom 或 Playwright 做 app.js 冒烟：加载 index.html、模拟 storage 事件与 `window.PondHost`、打开三面板、触发投喂/改名/放生，断言 DOM 与 localStorage；② 补 EN-01（资源引用存在性）、EN-02（V 同步）静态测试；③ 加 `node --check` 全量语法检查与 eslint 推荐规则（先 warn 后 error），核心模块设覆盖率阈值；④ Java 侧补 JVM 单测（LockLogic 纯函数）或自动抽取双端常量做同构断言。
- **预估工作量**：L
- **验收点**：新增测试在故意破坏（删事件绑定、改 V）时确实失败；CI 全绿；覆盖率可查。

#### EN-07 四端判定与 body class 耦合分散，安卓时钟魔法数字双份维护，`?android=1` 可在任意浏览器开启安卓分支
- **严重级别**：P2 ｜ **类别**：多端与配置 ｜ **证据类型**：已验证事实
- **证据**：
  - 端判定：`app.js:314` `wallpaperMode = new URLSearchParams(location.search).get('mode')==='wallpaper'`；`app.js:318` `androidHost = ...get('android')==='1' || !!window.PondHost`；Windows 壳走 `https://pond.local`（`PondWindows.cs:17,30,52`），SW 注册用 `!location.hostname.endsWith('.local')` 排除（`index.html:38`）；WE 走 `window.wallpaperPropertyListener`（`app.js:1146`）
  - body class 强耦合：`app.js:315/319` 加 `wallpaper/android`；`app.js:516` 切 `sunny/cloudy/rain/snow/night`；`app.js:346` `reduced-motion`；`app.js:403` `gl`；另有 `zen`、`clock-adjusting`、`android-info-yield`、`loop-recording`、`term-day`；CSS 直接依赖：`style.css:67`、`:146–147`、`:195–201`
  - 安卓时钟常量双份：`app.js:33` `ANDROID_CLOCK_SAFE={dockReserve:60,dockTopPhone:94,dockTopWide:81,dockGap:6,topMin:2,sideReserve:20,snapPx:24}`；`style.css:135–143` `body.android{--dock-reserve:60px;--dock-top:81px;--dock-gap:6px;...}` 与 `@media(max-width:600px){body.android{--dock-top:94px;}}`；`clock-position.test.cjs:148–186` 有漂移守卫
- **问题与影响**：新增端或改 class 名需同时改 JS/CSS/测试，漏改即静默失效（测试只覆盖时钟一块）；魔法数字是「两份事实 + 测试守卫」而非单源；任意浏览器 `index.html?android=1` 都会进入安卓分支，排查「安卓 bug」时易被误导（该参数被 `PondWeb.java:52` 显式使用，不能简单删除）。
- **修改建议**：① 收敛为单一 `platform` 模块输出 `{android,windows,web,we,wallpaper}` 与能力位，body class 由该模块统一写入，禁止业务代码直接 `classList.add` 端类；② 时钟几何改 CSS 变量单源（JS `getComputedStyle` 读 `--dock-top`，或 JS 注入、CSS 消费），保留漂移测试；③ `?android=1` 限定为调试钩子（仅 localhost/`?debug=1` 生效）或在注释/测试中明确用途。
- **预估工作量**：M
- **验收点**：四端判定表有测试；时钟常量只在一处定义；桌面浏览器 `?android=1` 行为有文档说明。

#### EN-08 Windows 多显示器每屏一个完整 WebView2 实例；遮挡暂停仅靠 `Visible=false`
- **严重级别**：P2 ｜ **类别**：性能 / 架构 ｜ **证据类型**：已验证事实（多实例）；`Visible=false` 节流效果需运行验证
- **证据**：
  - `PondApp.cs:142–147`：`foreach (var screen in Screen.AllScreens) { var wall = new WallpaperForm(screen); if (await wall.Start(env, OnSave, OnProcessFailed)) walls.Add(wall); ... }`——每屏一个 `WallpaperForm` + 独立 WebView2（`PondWindows.cs:23–53`），各自加载完整 index.html（WebGL、AudioContext、定时器、storage 全量启动）
  - `PondApp.cs:222` 起 `UpdateVisibility` 每秒检测前台全屏窗口，对每屏调 `w.SetHidden(locked || coveredHere)` 与 `SetPaused(w, userPaused)`；`PondWindows.cs:130–134` `SetHidden` 仅 `View.Visible = !hidden`，注释称「WebView2 throttles a hidden view; the page sees document.hidden and rests」；`PondApp.cs:214–219` 的 `pondControl.pause(true)` 只在用户手动暂停时调用，遮挡路径不下发
- **问题与影响**：双屏/三屏用户的 GPU、内存、CPU、音频实例随屏数线性增长；若 `Visible=false` 在 WebView2 中不触发 `visibilitychange`/不暂停 rAF（需运行验证），被全屏窗口遮挡的屏幕仍持续渲染，与注释的节能意图不符；每屏都跑音频合成与天气轮询。
- **修改建议**：① 遮挡/锁屏时除 `Visible=false` 外显式下发 `pondControl.pause(true)`（并入 covered 条件），恢复时发 false；② 真机验证 `Visible=false` 后页面 `document.hidden` 与 rAF 状态，加日志（`app.js:425` fps 日志可扩展）；③ 中长期评估单窗口跨屏或共享渲染纹理。
- **预估工作量**：M
- **验收点**：双屏遮挡其中一屏时日志显示该屏 paused、GPU 占用下降；多屏存档同步不丢字段。

#### EN-09 安卓帧桥在 `drawBitmap` 前关闭 `HardwareBuffer`，部分机型可能空帧/花屏（需真机验证）
- **严重级别**：P2 ｜ **类别**：健壮性 / 性能 ｜ **证据类型**：需运行验证的推测（代码顺序为已验证事实）
- **证据**：
  - `PondWallpaperService.java:149–156`：`HardwareBuffer buffer = ... image.getHardwareBuffer() ...; Bitmap bitmap = Bitmap.wrapHardwareBuffer(buffer, ColorSpace.get(...)); buffer.close(); if (bitmap == null) return; Canvas canvas = holder.lockHardwareCanvas(); ... canvas.drawBitmap(bitmap, 0, 0, copyPaint); ... holder.unlockCanvasAndPost(canvas);`
  - `PondWallpaperService.java:164–166` finally 中再 `image.close()`；`ImageReader` 以 `maxImages=3` 创建（L130）
  - 真机注释集中在锁屏与选择器链路（`LockLogic.java:62`、`LockWallpaper.java:30,75,85`、`MainActivity.java:285`、`PondWeb.java:236`），帧桥 `copyFrame` 本身无对应机型验证注释
- **问题与影响**：按 Android 文档，`Bitmap.wrapHardwareBuffer` 不接管 buffer 所有权，buffer 应在 bitmap 使用期间保持有效；当前在 `drawBitmap/unlockCanvasAndPost` 前就 `buffer.close()`，部分机型可能出现空帧、花屏或绘制失败（异常被 L162–163 catch 后仅 logcat）。一旦帧桥持续失败，又会撞上 EN-01（兜底静态画也不存在），用户看到纯色空屏。
- **修改建议**：① 不在 draw 前手动 close，交由 `image.close()` 统一回收（或在 `unlockCanvasAndPost` 之后再 close），加注释说明所有权；② 增加连续帧失败计数与看门狗：N 秒内 `frames` 不增长自动切 direct 路径（`debug.skypond.direct` 已有，可做成运行时降级）并 `setStatus` 暴露；③ 原生/小米/OPPO/三星多机型真机长测。
- **预估工作量**：S
- **验收点**：多机型壁纸运行无空帧；logcat 无持续 `frame copy failed`；失败时自动降级且兜底图可用（依赖 EN-01）。

#### EN-10 存档仅 localStorage 单份、无导出/备份，写失败仅 toast
- **严重级别**：P2 ｜ **类别**：数据安全 ｜ **证据类型**：已验证事实
- **证据**：
  - `app.js:352–353`：`const data=JSON.stringify({rev,fish:...,queue,settings,daily,...}); try{localStorage.setItem('skypond-v1',data);}catch{toast('浏览器暂时无法保存，下次打开可能无法恢复记录');}`——无 IndexedDB/文件备份/导出
  - Windows 数据目录固定 `%LOCALAPPDATA%\SkyPond\WebView2`（`PondApp.cs:116`），清理工具、卸载残留、磁盘损坏都会丢档；安卓 `AndroidManifest.xml:24` `android:allowBackup="true"`，但 WebView localStorage 是否随 Auto Backup 恢复需运行验证
  - 存档含用户命名、食量排行、成长天数、队列，属长期情感数据
- **问题与影响**：用户数月养成的锦鲤与排行在 localStorage 被清后不可恢复；当前只有「写失败提示」，无主动备份/导出入口。
- **修改建议**：① 设置面板增加「导出存档 / 导入存档」（JSON 文件，导入复用 `sanitizeSave`，`core.js:214`）；② Windows 壳退出/定时把 `skypond-v1` 复制到 `%LOCALAPPDATA%\SkyPond\backup\`（保留最近 N 份）；③ 安卓利用 `allowBackup` 并验证 WebView 数据备份，或提供导出到 Download。
- **预估工作量**：M
- **验收点**：导出文件可在全新环境导入且鱼名/食量/成长不丢；备份轮转有测试。

#### EN-11 安全健壮性小项：存档只试第一个 key、file:// 导航过宽、壁纸视图开 DevTools、自定义音频名未转义
- **严重级别**：P3 ｜ **类别**：安全健壮性 ｜ **证据类型**：已验证事实
- **证据**：
  - `app.js:237–238`：`const STORAGE_KEYS=[...]; let saved=null; try{saved=sanitizeSave(JSON.parse(STORAGE_KEYS.map(k=>localStorage.getItem(k)).find(v=>v)));}catch{}`——`find(v=>v)` 取第一个非空 key；若 `skypond-v1` 存在但 JSON 损坏，catch 后 saved=null，不会再尝试三个旧 key
  - `MainActivity.java:140–144`：`if (request.getUrl().toString().startsWith("file:")) return false;` 对所有 file: URL 放行；`PondWeb.java:43` `s.setAllowFileAccess(true)`
  - `PondWindows.cs:35`：`core.Settings.AreDevToolsEnabled = true; // F12 in the interactive window`——对壁纸视图与交互窗口所有 WebView2 生效
  - `app.js:1111`：`${PondAudio.CUSTOM_SOUNDS.map(s=>`<option value="${s.id}" ...>${s.name}</option>`)}` 中 `s.id/s.name` 未走 `esc()`；当前 `audio.js:10–12` `CUSTOM_SOUNDS` 为空数组、`sounds/` 目录不存在，当前不可利用
  - 正面：`app.js:4` 完备 `esc()`；城市名/鱼名/天气/桥返回值均走 textContent 或 esc；`PondWeb.java:165` 与 `PondWindows.cs:62–79`（`JsString` 含 U+2028/U+2029 转义）均有 JSON 转义
- **问题与影响**：低概率/纵深防御：旧 key 迁移在主 key 损坏时失效；file: 白名单过宽；壁纸视图 DevTools 暴露；未来用户上传音频名插值可能形成存储型 XSS。
- **修改建议**：① 解析改逐 key `try/catch` 回退；② file: 导航限定 `file:///android_asset/` 前缀；③ `AreDevToolsEnabled` 仅交互窗口开启；④ `CUSTOM_SOUNDS` 插值走 `esc()` 或 DOM API。
- **预估工作量**：S
- **验收点**：损坏主 key 能回退旧 key（测试）；非 asset 的 file: 导航被拦截；壁纸视图 F12 不可用。

#### EN-12 工程卫生：定时器无生命周期、spriteCache 假 LRU、死 CSS/死分支/重复表达式
- **严重级别**：P3 ｜ **类别**：可维护性 ｜ **证据类型**：已验证事实
- **证据**：
  - `app.js:1103–1108`：`wpCardTimers` 只在重复调用时清旧定时器，面板关闭/dialog close 不清理，回调靠 `$('#wp-status')` 空值兜底；`app.js:940/942/944/811` 常驻定时器无统一注册表
  - `app.js:395`：`fishCanvas` 命中缓存不重新 set，淘汰的是「最早插入」而非「最久未用」，与 LRU 预期不符；改名/放生不删旧 key（容量 120 有界）
  - 死选择器（全仓 HTML/JS 零引用）：`style.css:59` 的 `.weather-card/.wc-top/.wc-when/.weather-line/.weather-foot/.top-center`、`.dock-button[data-panel=ranking]`；`style.css:76` `.term-day .weather-card`；现行 `.weather-float` 在 `style.css:89–117`
  - 重复表达式：`app.js:421` 内联 `1000/Math.min(hostFps,effectiveQuality()==='eco'?30:60)` 与 `app.js:379` `targetFps()` 完全同义；死分支：`app.js:1146` 处理 `properties.fps`/`properties.noise`，但 `project.json` 无 `fps`/`noise` 字段；`audio.js:9–12` `CUSTOM_SOUNDS` 恒空且 `sounds/` 不存在
  - 重复样式：`.masthead` 在 `style.css:3` 与 `:58` 各定义一次
- **问题与影响**：死规则/死分支误导维护者；重复表达式改一处漏一处；CSS 体积与认知负担增加（37.7KB / 207 物理行，最长行 9522 字符）。
- **修改建议**：① 建立 timers 注册表，页面隐藏/面板关闭时清理；② spriteCache 命中时 `delete+set` 实现真 LRU；③ 删除零引用选择器与死分支，跑 155 测试 + 三端冒烟；④ frame 改用 `targetFps()`；⑤ WE 若不提供 fps/noise，删除映射或在 `project.json` 补全并加测试；⑥ 合并 `.masthead` 重复定义。
- **预估工作量**：S
- **验收点**：grep 零命中；测试全绿；三端视觉无变化。

#### EN-13 文档漂移与硬编码中文（技术债）
- **严重级别**：P3 ｜ **类别**：发布风险 / 可维护性 ｜ **证据类型**：已验证事实
- **证据**：
  - `docs/maintenance.md:3`「流程基线：v1.3.0（2026-12-02）」而当前 1.3.2；`:10` 称 CI 三件套但未提 `ci.yml` 的 `npm run build` 与双端 packages 作业（`ci.yml:20–57`）；`:16` 未提 `index.html ?v=` 与 `sw.js V` 两处缓存令牌；`:23`「Windows 上必须显式展开文件列表」在本机 Node v22.23.2 实测 `node --test tests/*.test.cjs` 155/155 通过
  - 前端硬编码中文：`app.js` 模板与 toast、`index.html` `lang="zh-CN"`；Windows 托盘菜单 `PondApp.cs:302–343`、权限提示 `:85–89`；安卓 `PondWallpaperService.java:112/160`、`PondWeb.java:153/272`、`MainActivity.java:232/259` 等；无 i18n 字典/检测
- **问题与影响**：按旧手册操作易漏跑构建、漏递增 V；多套编号（semver 1.3.2 / 缓存令牌 130）无说明；硬编码中文对当前中文定位不是缺陷，但若未来出海需三端全量改造。
- **修改建议**：① 更新 maintenance.md 基线版本、CI 实际作业、发版清单（加 V 递增与资源存在性检查）、测试命令的 Node 版本前提；② 明确「semver」与「缓存令牌」是两套编号；③ 在 docs 明确记录「不做 i18n」决策，若计划多语言则从前端抽 `strings.js` 起步。
- **预估工作量**：S（文档）/ M（前端抽取）/ L（三端完整 i18n）
- **验收点**：文档逐条与 scripts/workflows 对照无矛盾；i18n 决策写入 docs。

---

## 四、分阶段路线图

### 立即修（本轮迭代，总量约 1–2 人日，全部 S/M）

| 顺序 | 编号 | 动作 | 工作量 |
| --- | --- | --- | --- |
| 1 | EN-01 | 安卓兜底图改 `assets/pond.webp`（或补生成步骤）；加资源引用静态测试 | S |
| 2 | EN-02 | `?v=130`/`sw.js V` 立即升到 `132`；`version.mjs check` 加一致性断言；`maintenance.md` 补「换 JS/CSS/图片必升 V」 | S/M |
| 3 | FR-01 | `#toast` 移到底部 dock 上方或 `z-index:100000` + 让位 masthead（仅交互窗口/网页普通态） | S |
| 4 | FR-02 | `reduced-motion` class 移出 `!saved`；加全局 `@media (prefers-reduced-motion)` 兜底（桌面/zen 时钟同样受益） | S |
| 5 | MI-01 | pond-hint 首次访问一次性显示，点击水后永久移除（交互界面/安卓 App 普通态；zen/壁纸已隐藏） | S |
| 6 | MI-02 / MI-03 | 设置页 `small` 砍 ≥60%、删诗意填充与 footer；安卓 330 字 note/引擎行/vivo 提示收进 `<details>` 与条件渲染 | S/M |
| 7 | AE-03 | 夜间卡改深黛底 + 米白字（含安卓时间卡两处） | S |
| 8 | FR-03 | dock 全部补 `title`；焦点环选择器补 canvas/`[role=button]` | S |
| 9 | AE-02 第 1 步 | 在 `:root` 落地 10 色 + 5 档字号 + 4 圆角 + 2 阴影令牌，先替换面板与卡片高频色值 | M |

### 短期（2–4 周，M 级为主）

1. **极简改版（仅普通交互态与面板；桌面/zen 不动）**：AE-01（普通态层数 6→≤4、完整卡按需展开、`body.idle` 自动收敛，保持桌面/zen 2 元素）、MI-05（普通态隐藏/合并每日寄语→与桌面一致 2 处；不要动桌面 `#weather-note`）、MI-06（删 weather-info 灰盒、隐私说明折叠，仅四时面板）、MI-04（删 description 与重复 7 天）、MI-07（删普通态与面板英文 eyebrow）。
2. **审美统一**：AE-04（字体三族 + 5 档字号）、AE-05（宣纸卡替代玻璃拟态含桌面精简卡、圆角/阴影收敛、勾选印章化、主操作汉字化）、AE-06（翻牌 3D 改淡入，直接改善桌面/zen 时钟）、AE-07（竖诗避让与移动端朱印恢复，直接关系桌面仅有的两元素之一）、AE-10（桌面/zen 精简卡小字上调 + 普通态字号层级 + 补拍桌面/zen 带卡截图）、AE-02 收尾（`pages.css` 共用令牌、合并重复定义）。
3. **前端缺陷**：FR-04（对比度 ≥4.5:1，含桌面精简卡小字）、FR-05（按钮不折行 + 断点重构）、FR-07（节能档/弹窗关模糊或降帧）、FR-06（P3：退出按钮发现性与 zen 文案说明，不改 zen 构成）。
4. **安卓多端**：AE-08（仅安卓 App 普通主界面：时间卡并入顶部品牌卡，取消 168px 死区；安卓壁纸/zen 不改）、AE-09（UI 绿收敛、回退色调对齐、锁屏画风决策与多机型安全区复核）、FR-06 P3（退出按钮不透明度/首次 zen 提示）。
5. **工程**：EN-04 拆分第一步（先抽 `settings-store/sync/clock/android-clock/panels` 纯逻辑与模板）、EN-03（rev 改单调计数 + 字段级合并 + 双窗口测试）、EN-10（存档导出/导入）、EN-12（清死 CSS/死分支与假 LRU）。

### 长期（1–2 月，L 级）

1. EN-06：引入 jsdom/Playwright 做 app.js 行为冒烟 + eslint + 覆盖率 + 资源存在性门禁。
2. EN-04 收尾：app.js 降到 300 行以内，构建注入版本号。
3. EN-05 / EN-08 / EN-09：安卓壁纸 30fps 封顶、labels 离屏缓存、帧桥 buffer 生命周期与失败降级；Windows 多屏遮挡显式暂停、评估减少 WebView2 实例。
4. EN-07：收敛 `platform` 模块与能力位；时钟常量单源。
5. EN-13：文档治理与 i18n 决策；建立每版「美术截图 + 桌面端截图」回归归档。

---

## 五、验收清单

**极简信息**
- [ ] 三个面板顶部无诗意 description；设置页 `small` 文案总量较现在减少 ≥60%，保留项均为 ≤10 字的操作后果说明（仅面板打开态）
- [ ] 安卓设置面板首屏无不滚动即见的长段灰字；330 字锁屏 note、引擎技术行、vivo 提示不在默认视图常驻（仅面板打开态）
- [ ] 交互窗口/网页/安卓 App 普通态投喂过一次后 `#pond-hint` 不再出现；安卓 App 主界面底部只余「时间卡 + dock」两层；桌面/zen 精简卡+竖排诗保持不变
- [ ] 交互窗口/网页普通态同屏同类型文学文本 ≤2 处（与桌面/zen 现状一致）；`#weather-info` 灰盒与「苗期 7 天成年」重复提示已删除
- [ ] 全仓无 8px 全大写英文 eyebrow（或品牌卡仅保留 1 处且 ≥9px / 对比 ≥4.5:1）

**中国风审美**
- [ ] `:root` 设计令牌落地：UI 色值 100% 走 `var(--*)`、字号 5 档、圆角 ≤4 种、阴影 ≤2 档；`pages.css` 与应用同令牌；`theme-color`/body 背景一致
- [ ] 夜间信息卡（桌面/zen 精简卡 + 安卓时间卡）文字运行对比 ≥4.5:1，不发灰发白
- [ ] 字体仅 3 个令牌，最小字号 ≥9px，无 6/8.5/9.5px 碎档；桌面/zen 精简卡内辅助文字 ≥11px（移动 ≥10px），普通交互态辅助文字 ≥11px
- [ ] 桌面/zen 常态保持 2 个固定文本元素（精简卡 + 竖排诗；zen 仅多一个退出按钮），未引入新层
- [ ] 交互窗口/网页/安卓 App 普通态默认同屏 ≤4 层；无操作 8s 自动收敛到接近 zen；完整卡（齿轮/节气/每日寄语）按需展开
- [ ] 卡片呈哑光宣纸质感（含桌面精简卡）；原生绿勾与 18px 易误读图标已替换；竖排诗不与鱼身重叠且移动端（含安卓壁纸/zen）朱印可见
- [ ] 桌面/zen 精简卡态与交互窗口普通态在 1920×1080 / 2560×1440 各有截图归档

**前端交互**
- [ ] toast 在交互窗口/网页普通态的 1280/1920/360/390 宽度下完整可见，不被 masthead/weather-float 遮挡（壁纸层不显示 toast）
- [ ] 有存档用户开启系统减弱动态后刷新：时钟不翻页、寄语不翻转、按钮无过渡（含桌面/zen 精简卡时钟）
- [ ] 所有 dock 按钮 hover/focus 有名称提示；canvas/竖排诗有品牌焦点环；空格投喂与 aria-label 一致
- [ ] 360/390/768/1024/1280 宽度下「换一句」单行、无重叠；跨 1000px 无明显跳变
- [ ] zen 可见元素=精简卡+竖排诗+退出按钮（壁纸层无退出按钮），退出按钮静止时可发现性经截图确认；低端机/集显打开设置面板帧率 ≥30fps

**代码与发布**
- [ ] `node scripts/version.mjs check` 能拦截 `index.html ?v=` 与 `sw.js V` 不一致；当前 V=132；发版后老缓存刷新拿到新资源
- [ ] 安卓兜底图文件存在于仓库与 APK；新增资源引用存在性测试；`debug.skypond.still=1` 显示静态池塘
- [ ] `node --test tests/*.test.cjs` 全绿且新增行为测试在故意破坏时失败；`npm run build` 通过
- [ ] 双窗口并发改不同字段后两者都保留（自动化测试）；存档导出/导入往返不丢字段
- [ ] 安卓帧桥多机型无空帧；Windows 多屏遮挡时该屏日志显示 paused、GPU 占用下降
- [ ] 死 CSS/死分支清理后 grep 零命中、三端视觉无变化；`maintenance.md` 与 scripts/workflows 一致

---

## 六、审查边界与待运行验证清单

**已验证事实（可逐行复核）**：所有 `文件:行号` 引用均来自对 `D:\Apps\SkyPond-src` 当前 HEAD（`1239816`，工作区干净）的只读读取；`node --test tests/*.test.cjs` 155/155 通过；`node scripts/version.mjs check` 通过；`assets/pond.jpg` 不存在；`D:\Apps\SkyPond\web\app.js` 与源码 SHA256 一致；`docs/adversarial-review-2026-12-17.md` 为本报告唯一新增文件。

**需运行验证的推测（静态审查无法定论）**
1. FR-01：toast 与 masthead/weather-float 在 1280/1920/390/360 宽度下的实际遮挡视觉（CSS 层叠已确认）。
2. FR-04 / AE-03：毛玻璃半透明底压在变化池塘上时，小字与夜间卡文字的真实对比度（需运行取色）。
3. FR-05 / AE-08：1000px 断点跳变观感、360px 下 weather-float 与设置行是否溢出、安卓 168px 处 masthead 与时间卡/竖诗真机碰撞。
4. FR-03：canvas/verse 在各浏览器 UA 默认焦点环外观；dock 点击后焦点去向与空格投喂实际行为。
5. FR-07 / EN-05：低端安卓 WebView2/集显 Windows 上多毛玻璃 + WebGL 实际帧率；安卓壁纸 60fps + 帧桥拷贝的功耗与 30fps 封顶影响（可用 `app.js:425` `[pond] fps` 日志）。
6. AE-04：24KB `skypond-serif.woff2` 子集是否覆盖全部面板标题与 19 联诗句用字（缺字回退风险）。
7. AE-10 / AE-01（更正后）：`docs/screenshots` 无桌面/zen 带精简卡的截图与桌面普通交互态截图；需补拍验证 1080p/2K 下精简卡 8–10px 小字与 13–16px 竖排诗的可读性、竖诗与鱼重叠、普通交互态 6 层观感（本次尝试本地无头浏览器渲染截图超时终止，未产出文件）。
8. AE-09：无 WebGL 回退（`style.css:57` CSS filter）与 GL LOOKS 的观感一致性。
9. AE-09：锁屏顶部留白在 ≥3 款主流安卓机型时钟下的适配（现仅 vivo V2309A 验证）。
10. EN-03：双窗口并发编辑丢失更新的精确时序（建议 Playwright/jsdom 双实例复现）。
11. EN-08：WebView2 `View.Visible=false` 是否触发页面 `visibilitychange`/rAF 暂停。
12. EN-09：`buffer.close()` 提前于 `drawBitmap` 在小米/OPPO/三星/原生等机型的稳定性（需多机型长测）。
13. EN-10：Android `allowBackup=true` 是否实际备份 WebView localStorage。
14. EN-02：真实 Cloudflare Pages + SW 环境下老用户的缓存命中时长（机制推断为 HTTP 1h + SW cache-first 图片长期缓存）。
15. CI：`ci.yml` packages 作业在 GitHub Actions 的实际通过情况（本次未联网，未执行构建；仅静态审查 workflow 与脚本）。

**审查边界**：本次仅只读审查与报告撰写，未修改任何源码、配置或 `D:\Apps\SkyPond` 发布目录，未执行构建，未联网，未提交 git；报告中的工作量均为有经验开发者的粗估，实际以排期为准。**2026-12-18 复核更正**：只读核对 `index.html` / `style.css` / `app.js` / `PondWindows.cs` / `PondWeb.java` 的 zen、wallpaper、android 显隐规则并更新本报告，未改动任何源码/配置/发布目录；尝试用本地无头 Chrome 渲染普通态 / `?mode=wallpaper` / zen 截图因加载超时终止，未产出可用截图文件，视觉结论以源码规则、现有截图（已区分「安卓 App 主界面」「面板」「无 UI 纯池塘」）与用户现场反馈为准。