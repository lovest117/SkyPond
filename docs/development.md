# 半亩方塘 · 本地运行与开发

README 面向宣传与安装，这里收录开发相关的完整细节。完整功能清单见 [features.md](features.md)。

## 本地运行

纯 HTML、CSS、WebGL2 和原生 JavaScript，无运行时依赖，不需要安装 npm 包；不支持 WebGL2 的环境自动退回 Canvas 2D。直接双击 `index.html` 可体验池塘；推荐通过本地服务运行，以获得稳定的本地存档和城市天气查询体验：

```sh
npm run dev
# 或
node scripts/serve.mjs
```

打开 <http://localhost:5173>。默认仅监听本机，`PORT=8080 npm run dev` 可更改端口。

## Wallpaper Engine

```sh
npm run build
```

构建结果位于 `dist/`，包含静态文件和 `project.json`。在 Windows 的 Wallpaper Engine 壁纸编辑器中选择「创建壁纸」，打开 `dist/index.html` 并保持其余文件的相对路径；如需直接打开项目，使用包含 `project.json` 的构建目录。

已经接入 `wallpaperPropertyListener`，支持宿主暂停与天气、雨量、雪量、速度、界面显隐、声音开关、水声开关与种类、天气环境音、禅意音乐和总音量属性。自定义属性定义在 `project.json`；若导入向导新建了项目配置，可在编辑器「更改项目设置」中重新添加 `weather`、`rainamount`、`snowamount`、`speed`、`showui`、`sound`、`water`、`watertype`、`weathersound`、`music`、`volume` 属性。

Wallpaper Engine 版本未在 Windows 宿主内运行验证。

## 检查与构建

```sh
node scripts/version.mjs check   # 版本号一致性，以 version.json 为唯一来源
npm test
npm run build
```

后续功能计划见 [roadmap-1.3.0.md](roadmap-1.3.0.md)。

测试覆盖：追食和单次记账、食物落在身下也能吃到、长时间边界稳定性、游动姿态与体长、受惊逃离、避开荷叶、鱼食上限与过期、天气映射、异常存档清洗、手绘花纹持久化、纯红花色存档与像素颜色、青鲢混游与体形、各天气画面参数一致与云量、雨打荷叶的水花与颤动回稳、大雨闪电与雷声事件、鱼苗养成（同一天不重复计天、七天成年、老存档按成年兼容）、岸边排队进场顺序、四立节气边界、日出日落解析、昼四时段与入夜时刻、极昼或离线兜底、月相四档、当地时刻文案。

`npm run build` 只替换 `dist/` 中的网页文件，不会删除其中的 APK 等打包产物。

主要文件：

| 文件 | 内容 |
| --- | --- |
| `core.js` | 游动仿真（转向、加速滑行、避让、追食、脊柱）与存档逻辑，可在 Node 中测试 |
| `art.js` | 锦鲤、鳍、乌龟、蝴蝶、花瓣等贴图的程序化绘制 |
| `gl.js` | WebGL2 渲染：涟漪模拟、焦散、阴影、折射合成、精灵批量绘制；Canvas 2D 退回方案 |
| `scene.js` | 乌龟、蝴蝶、蜻蜓、萤火虫、花瓣、雨雪与天气光照，锦鲤的鳍和阴影；底图中浮于水面之物的标注与遮罩 |
| `now.js` | 把「此刻」换算成四时：气候带与四立节气、城市当地时刻、日出日落与昼夜时段、天文月相；纯函数，不碰 DOM 也不联网，可在 Node 中测试 |
| `audio.js` | 环境声、禅意音乐与互动水声的合成与调度 |
| `app.js` | 界面、面板、天气服务、主循环 |
| `assets/pond.webp` | 池塘底图（WebP，质量 82）；`assets/pond-data.js` 是同一张图的内嵌版本，由 `scripts/embed.mjs` 生成，让直接双击打开时 WebGL 也能读取 |

更换底图后运行 `npm run build`（或 `node scripts/embed.mjs`）重新生成内嵌版本。

## 发布

发布到 GitHub（创建公开仓库、推送代码，并把 `dist/` 中的各平台安装包发布为 Release）：

```sh
gh auth login              # 首次使用时登录
./scripts/publish-github.sh
```

日常发版走 CI，不必在本机打包：改 `version.json` → 写 `docs/release-notes-<版本>.md` → 提交并推 `main` → 打与版本号相同的 tag 并推送（`git tag v1.2.0 && git push skypond v1.2.0`）。`.github/workflows/release.yml` 会校验 tag 与 `version.json` 一致，在 runner 上构建 Windows / Android / Web 三个包、生成 `SHA256SUMS.txt`，并把发布说明一起挂到 Release；`ci.yml` 在每次推 `main` 时跑版本校验、单元测试与静态构建。

之前的两个演示素材（`SkyPond-wallpaper-demo.mp4`、`SkyPond-AOD-demo.gif`）拍的是旧界面，v1.2.0 里暂时撤下，按新的四时面板与此刻此地重录后再补到 Release；想看旧观感可以去 [v1.1.0](https://github.com/lovest117/SkyPond/releases/tag/v1.1.0)。

## 素材与服务

池塘底图使用内置 imagegen 生成（`assets/pond.png` 为原图，`pond.webp` 为压缩后的运行版本，四季背景同理）；锦鲤、小乌龟、蝴蝶、蜻蜓、水波、焦散与雨雪均由代码绘制，所有声音由代码合成。更换底图时需同步修改 `scene.js` 中 `FLOATERS` 的荷叶与荷花标注。没有提取原视频的图片、代码或音频。生成提示词见 [assets/ARTWORK.md](../assets/ARTWORK.md)。本项目基于开源项目「碧池观鱼」二次创作，画面素材与部分布局与原作存在差异。

天气服务：[Open-Meteo](https://open-meteo.com/)，[地理编码文档](https://open-meteo.com/en/docs/geocoding-api)。公共免费接口主要面向非商业使用，商业发布前请按其现行条款配置服务。

壁纸宿主接入参考：[Wallpaper Engine 官方文档](https://docs.wallpaperengine.io/en/web/api/propertylistener.html)。

## Windows 桌面动态壁纸（构建与实现）

```sh
./scripts/build-windows.sh
```

生成 `dist/SkyPond-<版本>-Windows.zip`（版本号取自 `version.json`）。需要 .NET SDK 8 或更高版本（可在 Linux 上构建；本机装在 `~/.dotnet`，或用 `DOTNET` 指定路径）。图标默认沿用仓库内的 `native/windows/AppIcon.ico`（环境里有 `sips` 时会按 `assets/app-icon.png` 重新生成），不影响出包。程序基于 .NET Framework 4.8 与 WebView2（Edge 内核），二者都是 Windows 10 / 11 自带，用户无需另外安装任何东西；若 Windows 10 缺少 WebView2，程序会提示并打开下载页。

使用：解压整个文件夹，双击 `SkyPond.exe`。池塘铺满每块屏幕的桌面背景，位于桌面图标之下（兼容 Windows 11 24H2 起改变的桌面层结构），不影响正常使用桌面。

- 在桌面空白处轻点：锦鲤游过来抢食（程序只“旁听”鼠标，不拦截任何点击）。壁纸上不显示按钮。
- 通知区域的锦鲤图标（右键）：打开交互窗口（投喂、起名、天气、声音、设置）、**设置**（季节 / 昼夜 / 天象可在菜单里直接改，不必开窗口；「四时与位置」「池塘设置」直达对应面板）、暂停壁纸动画、重载、开机时启动、退出；双击图标打开交互窗口。交互窗口里的改动即时同步到桌面壁纸。
- 某块屏幕被最大化或全屏的窗口挡住、或锁屏时，这块屏幕的池塘停止绘制。
- 资源管理器重启或显示器变化后自动重建壁纸；退出后桌面恢复为原来的系统壁纸。
- 数据和日志保存在 `%LOCALAPPDATA%\SkyPond`。每次启动都会往 `error.log` 写一段环境与桌面层记录。
- 桌面上没能铺上池塘时，不会留下一个盖住图标的全屏窗口；托盘图标会弹提示。
- 遇到问题：右键锦鲤图标 →「诊断日志…」，可复制全文、打开日志文件夹，或一键上传到匿名粘贴服务（dpaste，保留 30 天、无需账号），拿到链接发回来即可。日志已去掉用户名、电脑名与用户目录。
- 权限层：程序会比较自身与资源管理器的权限层；只有两者不在同一权限层时才拒绝启动。普通账户直接双击即可；UAC 关闭或内置 Administrator 导致整机同为管理员权限时，也会按同层权限尝试挂载。同理，需要完整解压整个文件夹（`web\` 子目录不能少）。
- 开机自启（1.3.1 重写，`native/windows/PondApp.cs` 的 `Startup` 类集中管理）：状态为三态 `StartupState { Unregistered, Enabled, DisabledBySystem }`。`Run\SkyPond` 无值=未注册；有值且 `StartupApproved\Run\SkyPond` 首 4 字节小端为 `03`=被任务管理器禁用；其余（含无批准记录，Windows 默认视为启用）=Enabled。`Enable()` 写带引号绝对路径、无参数的 Run 值，并显式写 12 字节启用标记 `02 00 00 00 00 00 00 00 00 00 00 00`（键缺失时 `CreateSubKey` 容错）；`Disable()` 删 Run 值与对应批准值，**不写 03**——任务管理器的禁用语义是「保留 Run + 写 03」，由 `ReadState` 识别为 `DisabledBySystem`，托盘重勾即写回 02 修复，避免留下「Run 已删却标禁用」的孤儿项。托盘勾选仅在 `Enabled` 时为真；被系统禁用时菜单项文案改为「开机时启动（已被 Windows 启动项管理禁用，点此重新启用）」，点击按 `IsStartup()!=Enabled` 重新启用。`CheckStartupHealth()` 在启动时检测旧值名 `BichiKoiPond` 与 Run 目标 exe 不存在，只写日志 + 托盘气泡，**绝不 `DeleteValue(OldRunName)`**；`SetStartup(bool)` 整体 try/catch，失败只记 `ex.GetType().Name` 与 `ex.Message`（不传异常对象，避免堆栈/完整路径）并弹错误气泡。`Diagnostics.EnvironmentReport()` 经 `AppendStartupReport` 追加只读「开机自启」段：Run\SkyPond / Run\BichiKoiPond 的值与目标存在性、StartupApproved\Run 两值解码、StartupApproved\StartupFolder、用户/公共启动文件夹项、`schtasks /query` 查到的相关计划任务（5s 超时、失败不影响报告）。C# 纯逻辑由 `tests/startup-autostart.test.cjs` 的 Node 同构端口 + 源码守卫覆盖；真实注册表行为需 Windows 真机复核。**F5 失效路径自愈（1.3.1 新增）**：`Start()` 在启动诊断头之后、`CheckStartupHealth()` 之前调用 `RepairStartupPath()`（`PondApp.cs` 调用点约 :76、方法定义 :433）。`Startup.RepairStaleRunPaths()`（约 :539）只遍历固定数组 `{PondApp.RunName, PondApp.OldRunName}` 这两个自有值名，**不调用 `GetValueNames` 枚举、绝不触碰其他程序的 Run 值**；对每个命中值用纯函数 `ShouldRepairRunPath(runCommand, targetExists, currentExists)`（约 :528，判定条件＝值非空白 `&&` 旧目标不存在 `&&` 当前 exe 有效，三者同时成立才修）决定是否改写；当前 exe 有效性由纯字符串函数 `IsPlausibleExePath`（约 :516：非空、长度≥4、无 `Path.GetInvalidPathChars()`、`.exe` 后缀忽略大小写、`Path.IsPathRooted`，不碰文件系统）与 `File.Exists` 共同判定。命中后 `run.SetValue(name, "\"" + Application.ExecutablePath + "\"", RegistryValueKind.String)` 原地改写（保持「带引号、无参数」写法），并 `CreateSubKey(ApprovedRunKey)` 为该 name 补写 `EnabledBytes`（02 启用批准字节），写 Diagnostics 日志，返回被修复值名列表；`RepairStartupPath` 收到非空列表后再调一次 `Startup.Enable()`（F1，幂等）确保批准状态为启用、弹 8 秒信息气泡「检测到开机启动项指向无效路径，已自动修复。」；整体 try/catch，失败走 F3 同款日志（只记异常类型与消息）+ Error 气泡。单实例 Mutex `Local\SkyPond`（`Program.cs`）保证 `SkyPond` 与历史名 `BichiKoiPond` 同时存在也不会双开，故 Repair 后 Enable 安全。纯函数同构端口与 C# 源码结构守卫在 `tests/startup-autostart.test.cjs`（12 项）。

验证范围：可执行文件、清单（按显示器 DPI 感知）、图标、WebView2 加载器（x86 / x64 / ARM64）均已检查，编译时警告视为错误且零警告，并已在 Windows 10 / 11 上实际启动运行验证。首次运行时 Windows 可能提示“已保护你的电脑”（未签名程序），点“更多信息 → 仍要运行”。

## 安卓动态壁纸（构建与实现）

> **状态说明**：Release 已提供签名好的 `SkyPond-<版本>-Android.apk`，可直接下载安装；也可自行构建。构建脚本 `scripts/build-android-linux.sh`（bash）调用 aapt2、d8、zipalign、apksigner 等 Android 构建工具，需一次性准备好工具链（见脚本头部注释）。

**构建前提**：JDK 17、Android Build Tools r34、Platform 34（默认置于 `~/android-build`，可用环境变量 `ANDROID_BUILD` 覆盖）；最低支持 Android 7.0（API 24），目标 SDK 34。

```sh
./scripts/build-android-linux.sh
```

生成 `android/build/SkyPond-<版本>-Android.apk` 并复制到 `dist/`（版本名、versionCode 与包名取自 `version.json`）。脚本每次都从当前网页源码重新拷贝资源，并沿用同一把签名密钥；同一包名（`panda.skypond.app`）的新版本可直接覆盖安装，池塘里的锦鲤和设置都会保留。旧包名 `com.skypond.koipond` 与 `panda.skypond.app` 是不同应用，需先卸载旧版再安装新版，数据不自动迁移。

**命名与资源现状**：Android 原生壳已完成品牌改名，自 Android 1.3.4 / versionCode 22 起包名为 `panda.skypond.app`（版本真源 `version.json` 的 `android.package`，`node scripts/version.mjs check` 会校验 Manifest / Java / 壁纸入口 / 构建脚本一致），应用名「半亩方塘」，签名密钥 CN=SkyPond；旧包名 `com.skypond.koipond` 仅存在于历史版本，无法覆盖升级到新包名（数据不自动迁移）。构建脚本会把 `pond.webp` 与春、夏、秋、冬四张四季背景图一并打包，Android 版可正常切换四季图片。

这是**手机桌面的动态壁纸**：池塘就在主屏幕（及系统允许时的锁屏）背景里游动，应用图标和小部件浮在水面上。

- 安装后第一次点开图标，会直接进入系统的动态壁纸预览，点「设置壁纸」即可；以后也可以在应用设置里点「设为壁纸」，或在系统「壁纸」设置里选择动态壁纸「半亩方塘」。
- 轻点桌面空白处投喂，锦鲤聚过来抢食；左右滑动翻页不会投喂。
- 壁纸上不显示任何按钮；点应用图标（或壁纸预览里的「设置」）打开完整的池塘，可投喂、给锦鲤起名、切换天气与声音。改动会立即同步到桌面壁纸。
- 桌面被应用挡住或熄屏时完全停止绘制，不耗电；显示时以 60 帧、按屏幕原生分辨率绘制（最高 3 倍像素密度）。设备跟不上时分两级自动降低精度（不低于 1 倍），页面每分钟在日志里记一行帧率与分辨率（`adb logcat | grep "\[pond\]"`）。
- 竖屏时池塘底图转四分之一，整方池塘（包括两侧的荷花丛与石头）铺满屏幕。

实现：系统只给动态壁纸一块绘图表面（Surface），WebView 不能直接画进去。池塘网页运行在私有虚拟显示器上的 Presentation 窗口里，由 GPU（含 WebGL）渲染；Android 10 起，虚拟显示器先渲染到 ImageReader，再由壁纸引擎用 `lockHardwareCanvas` 把每一帧画到壁纸上——这是所有手机都支持的常规壁纸绘制方式（上游曾改成让虚拟显示器直接写入壁纸表面，在部分厂商系统上会黑屏，所以这里保留 ImageReader 这一版）。若 10 秒内没有任何画面，或系统不允许显示该窗口，壁纸改为显示池塘静态画面而不是黑屏，原因写在应用「设置 › 手机动态壁纸」的状态里。

验证：已在 Android 14 / 15 / 16 模拟器（Pixel 6，WebView 113 / 133，主机 GPU）上安装并设为桌面与锁屏壁纸，确认池塘在主屏幕上以 60 帧、1082×2402 原生分辨率实时渲染，轻点空白处投喂、滑动不投喂，应用里切换下雨后桌面随之下雨，被应用遮挡时 CPU 占用降为零。

安装：把 APK 传到手机（隔空投送不可用于安卓，可用网盘/USB/局域网），点开安装并允许「安装未知来源应用」。