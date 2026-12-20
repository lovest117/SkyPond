> 历史记录：本计划对应 Android 1.3.3 / versionCode 21，当时包名为 `com.skypond.koipond`。自 Android 1.3.4 / versionCode 22 起发布包名统一为 `panda.skypond.app`，旧包名无法覆盖升级（数据不自动迁移）。

# Android 1.3.3（code 21）整改与复验计划

## 已完成
1. 对抗性静态审查：视觉一致性 / 沉浸去桌面化 / 交互状态 / 设置回归 / 性能可访问性（详见 `android-adversarial-review.md`）。
2. 集中修复 A1–A7、A9；code19 真机复验后补修两条 P1/P2：水声 select 文案截断（P1）、设置面板重开不回顶（P2）；code21 目检复核后补修两条：横屏 toast 避让铭牌（P1，A7 真机横/竖屏均验）、次要按钮单行（P2）。
3. 本地测试 224/224 通过；版本校验通过；vm Linux 工具链出包（测试签名，code 21）。
4. **最终包 code21 真机闭环复验（竖屏 + 横屏）**：
   - 设置页顶/底/声音区：水声 select 四字选项完整不截断（竖/横屏）；分组标题/开关/滑杆/脚注对齐，无错位/溢出/死链；面板关闭重开回到顶部；「换一句」「调整位置」次要按钮竖/横屏单行。
   - 沉浸态：无 Esc/kbd/键盘提示，退出胶囊可点、不被 inert 拦截，退出后 Dock 恢复；竖/横屏均不遮挡安全区/手势条。
   - 朱印 28×28 原素材不变形不裁切；铭牌在顶部安全区下沿，不压时钟/诗词/Dock。
   - 三态循环名/图标/aria/提示一致；杀进程重启与横竖屏轮换后保持互动方式（A6 闭环）；后台/恢复不丢。
   - 投喂/撩拨/落花关键帧；夜·有月捞月，白天/星夜无月点月位不触发（真机补图闭环）；四时轮回瞬态清理。
   - 横屏 skill 切换 toast 完整露出、不被铭牌压；竖屏 toast 206px 不遮铭牌；code21 logcat 0 匹配应用侧崩溃/JS 错误；PSS 314,634 KB（约 307MB）、电池 29.4°C、CPU/GPU 38.4°C 未见过热。
   - 旧文案扫描：惊扰/驱赶/撒花瓣/我的锦鲤/Esc/ESC/空格/全屏观鱼/fullscreen 全部清零。
   - 最终包无 WebView 远程调试：源码无 `setWebContentsDebuggingEnabled`，真机无 devtools socket、9222 无 target。
   - 系统设置已还原：`accelerometer_rotation=1`、`user_rotation=0`、`font_scale=1.0`，设备留在竖屏 App 内。

## 未闭环 / 存疑项
1. **P2 观察项**：原生勾选框 17×17px、滑轨 16px 高，热区由 72px 行级容器承担；控件自身 48dp 自洽留作后续优化。
2. **FORTIFY mutex 告警**：code18 时段 4 行；code21 时段 9 行均出自 `screencap` 截屏命令进程（非应用），根因未定位，未见应用崩溃/卡顿关联，继续观察。
3. 逐项结果与证据文件名见 `android-adversarial-review.md` 第五节、`release-notes-1.3.3-android.md` 验证结果。

## 发版前
- WebView 远程调试开关已从 `PondWeb.java` 整段移除（code20）；确认无其他调试开关残留（code21 复测 0 匹配）。
- 发版执行：经用户确认后提交并 push `main`，推送 tag `v1.3.8` 触发 CI Release，并同步更新网盘；Windows 1.3.8 正式图标与 v138 验收文件保持不变。

## 构建链路（备忘）
- Windows 打包排除：`.git build download dist node_modules android/build android/assets native/bin native/obj docs/mockups docs/screenshots docs/archive`。
- vm：解压到 `~/work/skypond-v134/src`；keystore 预置 `android/.skypond.keystore.keep`（`~/.skypond/skypond-test.keystore`）；`ANDROID_BUILD=/home/user/build/skypond-sdk bash scripts/build-android-linux.sh`。
- 产物 `dist/SkyPond-1.3.3-Android.apk`；回 Windows 核对 sha256 后 adb 安装。
