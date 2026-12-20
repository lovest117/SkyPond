# 半亩方塘 v1.3.5 更新说明

> 版本号 **1.3.5**（Windows FileVersion **1.3.5.0**；Android 版本字段保持 **1.3.2 / versionCode 16** 不变，本版未改动任何 Android 分支、布局与遮罩）。
> 本版为 Windows / 网页端一致性修复：统一所有弹层为“无毛玻璃的轻墨半透明遮罩”。

## 修复 / 优化

### 弹层遮罩统一为轻墨无模糊（仅 Windows / 网页）
- 统一覆盖 Windows/网页端全部模态遮罩：
  - 池塘设置 / 我的锦鲤 / 四时（`#panel` 原生 dialog）
  - loop 循环视频录制确认/引导（`dialog.loop-overlay`）
  - 完整「声音」浮层（改为原生 `dialog.sound-panel`）
  - 喇叭悬停迷你卡片保持无遮罩（不算模态），样式不变。
- 新增共享 CSS 变量 token：
  - 白天 `--modal-ink-day: rgba(20,38,32,.44)`（轻墨压暗，池塘仍可辨认）
  - 夜间 `--modal-ink-night: rgba(6,16,13,.58)`（深墨更沉，夜间更安静）
  - 所有桌面 modal 的 `::backdrop` 统一引用 `--modal-backdrop`，并强制 `backdrop-filter:none` / `-webkit-backdrop-filter:none`，彻底去掉原 `blur(7px)` / `blur(6px)`。
- 面板本体保持原有宣纸 / 深墨哑光质感，不加毛玻璃；文字对比度保持足够。
- 完整声音浮层改为原生 `<dialog>` + `showModal()`，与池塘设置 / 我的锦鲤 / 四时完全共用：
  - 同一个 `::backdrop` 遮罩规则（白天/夜间同步）
  - 同一套开合行为：关闭按钮、点遮罩外部、Esc 原生关闭；关闭后同步 `aria-expanded`
  - 打开时沿用 `activePanel || desktopSoundPanelOpen()` 的降载策略：跳过池塘重场景模拟/渲染、只走预览降载
  - 右下紧凑位置不变，不遮池塘中央。
- 桌面遮罩覆盖选择器全部限定 `body:not(.android)`；Android 原 `dialog::backdrop` 与 loop 遮罩规则、设置页与声音区保持原样。
- 版本升至 1.3.5；缓存令牌 `?v=132` → `?v=133`，`sw.js` `V='133'`；Android 保持 1.3.2 / 16。

## 验证
- `node --test tests/*.test.cjs`：**186 项全部通过**（新增 `tests/modal-mask-consistency.test.cjs`，并更新 `tests/sound-dock-ui.test.cjs`、`tests/visual-verse-settings.test.cjs`、`tests/interact.test.cjs`）。
  - 覆盖：所有桌面 modal `::backdrop` 使用同一 `--modal-backdrop` token、无 `backdrop-filter` / `blur`；白天/夜间 token 透明度克制且夜间更深；Android 基础遮罩规则未改。
  - 覆盖：声音完整浮层为原生 dialog、与 `#panel` 同一套遮罩外点击/Esc/关闭按钮行为、打开时沿用池塘重场景降载策略。
- `node scripts/version.mjs check`：通过（`✓ 版本号一致：1.3.5（Android 1.3.2/16，Windows 1.3.5.0）`，缓存令牌 133 一致）。
- 真实 Chrome 页面（1920×1080，HTTP 同源 + CDP）验证：
  - 白天：池塘设置、声音完整浮层、loop 遮罩计算样式均为 `rgba(20, 38, 32, 0.44)`，`backdrop-filter: none`；三者完全一致。
  - 夜间：三者均为 `rgba(6, 16, 13, 0.58)`，`backdrop-filter: none`。
  - 声音完整浮层：点遮罩外部关闭（`open=false`、`aria-expanded=false`）；Esc 原生关闭；关闭按钮正常；位置 `x=1524,y=545,w=372,h=439` 居中不挡池塘。
  - Android（`?android=1`）：池塘设置遮罩仍为 `rgba(25,59,52,.28)` + `blur(7px)`，未被桌面改动影响。
- 对比截图：
  - 白天：`docs/mockups/mask-settings-day-v135.png`、`docs/mockups/mask-sound-day-v135.png`
  - 夜间：`docs/mockups/mask-settings-night-v135.png`、`docs/mockups/mask-sound-night-v135.png`
  - 复现脚本：`docs/mockups/_capture-mask-v135.mjs`
- Windows 本地发布目录 `D:\Apps\SkyPond` 已替换为 1.3.5；旧 1.3.4 目录已备份为 `D:\Apps\SkyPond-backup-1.3.4-*`；用户数据 `%LOCALAPPDATA%\SkyPond` 保留；未推送远端、未创建 GitHub Release、未上传网盘。
