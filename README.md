<p align="center"><img src="docs/screenshots/icon-v130.jpg" width="128" alt="半亩方塘图标"></p>

<h1 align="center">半亩方塘</h1>

<p align="center"><i>半亩方塘一鉴开，天光云影共徘徊。</i></p>

<p align="center">把一池江南搬上桌面：锦鲤在云影里悠游，雨点敲荷，月落池心。<br>
闲来轻点水面，鱼群便摇头摆尾，来赴你一面之约。<br>
Windows · Android 动态壁纸，亦可在浏览器与 Wallpaper Engine 中赏玩。</p>

<p align="center"><a href="https://github.com/lovest117/SkyPond/releases/latest"><b>⬇ 下载最新版本</b></a></p>

![晴空池塘](docs/screenshots/hero-sunny-v130.jpg)

| 雨中荷叶 | 夜里满月 |
| --- | --- |
| ![雨中荷叶](docs/screenshots/hero-rain-v130.jpg) | ![夜里满月](docs/screenshots/hero-night-v130.jpg) |
| 雨天：荷叶上积起雨水、池面飘着低低的雨雾 | 夜里满月落在池心，鱼游得慢下来、画面自动走节能档 |

| 四时面板 · 此刻此地 | 我的锦鲤与食量榜 |
| --- | --- |
| ![四时面板](docs/screenshots/now-panel-v130.jpg) | ![我的锦鲤](docs/screenshots/koi-varieties-v130.jpg) |
| 勾上「跟随实时天气」，季节、昼夜、月相与天象都按当下时间地点自己走 | 面板末尾是同一批锦鲤的食量榜 |

| 手机：轻点投喂 | 手机：雨天 | 手机：四时 |
| --- | --- | --- |
| ![手机投喂](docs/screenshots/phone-feed-v130.jpg) | ![手机雨天](docs/screenshots/phone-rain-v130.jpg) | ![手机四时](docs/screenshots/phone-panel-v130.jpg) |
| 轻点空白处投喂，滑动不投喂 | 下雨时池面起雾、荷花被打湿 | 昼 / 夜并排，选哪边只出哪边的四个 |

## 池中光景

- **一池活水**：GPU 模拟的涟漪、折射与焦散，云影随风飘过池面；雨点、鱼吻水面、蜻蜓点水，都会激起圈圈水波。
- **锦鲤七色**：红白、大正三色、黄金、白写、丹顶、墨鲤、纯红，鳞片逐片绘出；还可手绘花纹、起名，从鱼苗喂满七日养成一尾大鱼。
- **池畔生灵**：青鲢结群巡游，小乌龟浮水换气，螃蟹在石上横行；白天蝴蝶蜻蜓停在荷上，夜里换萤火虫提灯。
- **四时流转**：春 · 新荷、夏 · 蝉鸣、秋 · 残荷、冬 · 静雪。勾上「跟随实时天气」，池塘便忠于你所在城市的气候与此刻——海口无冬，悉尼的十二月是盛夏，暖冬不落雪。
- **晴云雨雪**：雨打荷叶、叶心积水成汪，大雨偶有闪电滚雷；雪落无声，渐渐积起又慢慢化去。
- **诗签相伴**：右上角卡片写着时间、农历与节气，配一句应景的诗——「细雨鱼儿出」「满船清梦压星河」。
- **万籁可调**：水声、鸟鸣、虫吟、古琴、颂钵、风铃，全部由代码实时合成，默认静音，不扰清梦。
- **省电安心**：被遮挡或熄屏自动停绘；不做统计、不上传池塘内容，只有天气查询需要联网。

完整功能与操作细节见 [docs/features.md](docs/features.md)。

## 下载与安装

在 [Releases](https://github.com/lovest117/SkyPond/releases/latest) 获取对应平台的文件：

| 平台 | 获取方式 | 安装 |
| --- | --- | --- |
| Windows 10 / 11 | `SkyPond-<版本>-Windows.zip` | 解压整个文件夹，双击 `SkyPond.exe`；通知区域锦鲤图标控制 |
| Android 7.0+ | `SkyPond-<版本>-Android.apk` | 传到手机安装，允许「安装未知来源应用」，点开图标按提示「设置壁纸」 |
| 浏览器 / Wallpaper Engine | `SkyPond-<版本>-Web.zip` | 解压后打开 `index.html`；Wallpaper Engine 导入含 `project.json` 的目录 |
| 在线站点 | [skypond.pages.dev](https://skypond.pages.dev/) | 打开即玩，支持“添加到主屏幕”，第二次打开可离线显示 |

> 当前源码版本为 v1.3.0（气候带四季、节气当天亮相、388 城本地查询、托盘「设置」子菜单，尚未发布，详见 [v1.3.0 更新说明](docs/release-notes-1.3.0.md)）；Release 与在线站点仍是 v1.2.6，按 CI 流程打 tag 后才会生成各平台预编译包与 `SHA256SUMS.txt` 校验和。

Windows 首次运行若提示“已保护你的电脑”，点“更多信息 → 仍要运行”——那是 Windows 对未签名程序的正常提示。包内附 `README.txt`（三步装好）、`常见问题解决方案.md`（配图排障）与 `一键修复权限.bat`，不熟电脑也能照着装好。想先核验文件，用 Release 里的 `SHA256SUMS.txt`。

iPhone：iOS 不允许第三方应用提供动态壁纸，因此没有 iPhone 版本；可以在 Safari 中打开网页版全屏观赏。手机扫码打开网页版：

![半亩方塘网页版二维码](assets/qr-site.svg)

## 怎么玩

| 操作 | 效果 |
| --- | --- |
| 点击水面 | 投喂，或泛起涟漪并惊走附近的鱼（切换「投喂」按钮） |
| 我的锦鲤 | 选花色、在预览鱼身上直接手绘、起名，一次放入池塘；列表里改名、放生，末尾是食量榜 |
| 四时 | 「此刻此地」跟随实时天气，或手动切四季、昼夜、月相、天象与雨雪量 |
| H / Esc / 空格 | 隐藏界面 / 关闭面板 / 中央投喂 |

**Windows 桌面**：池塘铺满每块屏幕、位于桌面图标之下；轻点桌面空白处投喂。通知区域锦鲤图标右键可直接切换季节 / 昼夜 / 天象、暂停、开机自启，双击打开交互窗口，改动即时同步壁纸。被全屏窗口挡住或锁屏时自动停绘，退出后恢复原壁纸。数据与日志在 `%LOCALAPPDATA%\SkyPond`；遇到问题右键托盘「诊断日志…」。

**Android**：池塘就在主屏幕背景里游动，应用图标浮在水面上。轻点桌面空白处投喂，滑动翻页不投喂；点应用图标打开完整池塘，投喂、起名、换天气与声音，改动立即同步壁纸。被遮挡或熄屏时完全停止绘制，不耗电。

**Wallpaper Engine**：用 `npm run build` 后的 `dist/` 目录导入，天气、雨量、声音等可在壁纸属性里直接调，详见 [开发文档](docs/development.md)。

## 致谢与隐私

> 本作品基于开源项目「碧池观鱼」（[moli-xia/fishwallpaper](https://github.com/moli-xia/fishwallpaper)）二次创作：沿用其代码与素材，做了改名、平台调整与功能增补，非原作者官方版本。上游未声明开源许可证，本仓库不另外授予许可，引用或分发前请先联系原作者。

隐私：只有开启「此刻此地」或手动查询城市时，才把城市名或坐标发给 [Open-Meteo](https://open-meteo.com/)；不发送设备标识、不做统计，也不上传池塘内容。不联网时天气不可用，其余功能照常。

---

<p align="center">本地运行、代码结构、构建、测试与发版流程见 <a href="docs/development.md">开发文档</a> · 后续计划见 <a href="docs/roadmap-1.3.0.md">Roadmap</a></p>