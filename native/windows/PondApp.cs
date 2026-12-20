// 半亩方塘 · the Windows app: the pond as the desktop wallpaper on every screen, a tray icon to control it, and an
// interactive window. Every save one pond page makes is passed to the others, so they stay in step.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Win32;

namespace SkyPond
{
    internal sealed class PondApp : ApplicationContext
    {
        internal const string RunKey = @"Software\Microsoft\Windows\CurrentVersion\Run", RunName = "SkyPond";
        // 任务管理器「启动应用」的批准状态：Run 里有值但这里被标成 03 时，等于被系统禁用，托盘不能再显示勾选。
        internal const string ApprovedRunKey = @"Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run";
        internal const string ApprovedFolderKey = @"Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\StartupFolder";
        // v1.0.0 旧值名：只做提示，绝不静默删除（F2）。
        internal const string OldRunName = "BichiKoiPond";
        private readonly List<WallpaperForm> walls = new List<WallpaperForm>();
        private readonly NotifyIcon tray = new NotifyIcon();
        private ToolStripMenuItem soundItem;
        private readonly Timer watch = new Timer { Interval = 1000 };
        private readonly ShellWatcher shell;
        private CoreWebView2Environment env;
        private InteractiveForm window;
        private bool userPaused, locked, rebuilding, quitting, soundOn, opening;
        private string weather = "sunny";
        private string season = "spring";
        private bool night;
        // Taps on the desktop, seen through a low-level mouse hook (the desktop icons layer takes the real clicks).
        private IntPtr hook;
        private Native.LowLevelMouseProc hookProc;
        private Native.POINT downAt;
        private uint downTime;

        public PondApp()
        {
            shell = new ShellWatcher(() => Rebuild(1500));
            BuildTray();
            watch.Tick += (s, e) =>
            {
                if (AnyWallpaperLost()) { Rebuild(200); return; }
                UpdateVisibility();
            };
            SystemEvents.DisplaySettingsChanged += (s, e) => Rebuild(800);
            SystemEvents.SessionSwitch += (s, e) =>
            {
                if (e.Reason == SessionSwitchReason.SessionLock || e.Reason == SessionSwitchReason.ConsoleDisconnect || e.Reason == SessionSwitchReason.RemoteDisconnect) locked = true;
                if (e.Reason == SessionSwitchReason.SessionUnlock || e.Reason == SessionSwitchReason.ConsoleConnect || e.Reason == SessionSwitchReason.RemoteConnect) locked = false;
                UpdateVisibility();
            };
            // Start once the message loop runs, on the UI thread: every await below must come back to this thread,
            // where the windows are created (there is no WinForms synchronization context until a loop is running).
            var kickoff = new Timer { Interval = 1 };
            kickoff.Tick += async (s, e) =>
            {
                kickoff.Stop(); kickoff.Dispose();
                try { await Start(); }
                catch (Exception ex) { Report("启动失败", ex); Quit(); }
            };
            kickoff.Start();
        }

        private async Task Start()
        {
            // Always leave a readable record first: if this machine cannot put a window into the desktop, the log has
            // to say what the desktop looked like, even when the person cannot get the interactive window open.
            Diagnostics.Write("===== 启动 =====\r\n" + Diagnostics.EnvironmentReport());
            RepairStartupPath();
            CheckStartupHealth();

            bool elevated = Native.IsElevated(), shellElevated = Native.IsShellElevated();
            if (elevated != shellElevated)
            {
                string layers = elevated
                    ? "当前进程是管理员权限，而资源管理器是普通权限"
                    : "当前进程是普通权限，而资源管理器是管理员权限";
                MessageBox.Show("半亩方塘需要和资源管理器处于同一权限层。\r\n\r\n" + layers +
                    "，Windows 不允许把壁纸窗口挂到桌面层，池塘会变成一个盖住桌面的空白窗口。\r\n\r\n" +
                    "请退出后直接双击 SkyPond.exe；不要从管理员终端或“以管理员身份运行”的快捷方式启动。",
                    "半亩方塘", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                Diagnostics.Write("已拒绝启动：进程与资源管理器不在同一权限层");
                ExitThread();
                return;
            }

            if (!File.Exists(Path.Combine(PondPage.WebFolder, "index.html")))
            {
                MessageBox.Show("文件夹里缺少 web 子目录，池塘的网页没有跟着一起解压。\r\n\r\n" +
                    "请把整个压缩包解压成一个文件夹，再双击里面的 SkyPond.exe；不要把 exe 单独拖出来。",
                    "半亩方塘", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                Diagnostics.Write("已拒绝启动：缺少 web\\index.html");
                try { Process.Start(new ProcessStartInfo("explorer.exe", "\"" + AppDomain.CurrentDomain.BaseDirectory + "\"") { UseShellExecute = true }); } catch (Exception) { }
                ExitThread();
                return;
            }

            string runtime = null;
            try { runtime = CoreWebView2Environment.GetAvailableBrowserVersionString(); } catch (WebView2RuntimeNotFoundException) { }
            if (string.IsNullOrEmpty(runtime))
            {
                Diagnostics.Write("WebView2 运行时不可用");
                if (MessageBox.Show("半亩方塘需要 Microsoft Edge WebView2 运行时（Windows 11 自带，Windows 10 多数已通过更新安装）。\n\n现在打开下载页面吗？", "半亩方塘", MessageBoxButtons.YesNo, MessageBoxIcon.Information) == DialogResult.Yes)
                    PondPage.OpenInBrowser("https://developer.microsoft.com/microsoft-edge/webview2/");
                ExitThread();
                return;
            }
            Diagnostics.Write("WebView2：" + runtime);
            string data = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "SkyPond", "WebView2");
            // A wallpaper page is clicked through to the desktop's icon layer (see TapIfDesktop), so it never sees a real
            // user gesture; Chromium's autoplay policy would then keep its AudioContext suspended forever and the desktop
            // pond would stay silent however the sound setting is switched. The interactive window gets gestures itself,
            // which is why sound only ever worked there.
            var options = new CoreWebView2EnvironmentOptions("--autoplay-policy=no-user-gesture-required");
            env = await CoreWebView2Environment.CreateAsync(null, data, options);
            await BuildWallpapers();
            hookProc = OnMouse;
            hook = Native.SetWindowsHookEx(Native.WH_MOUSE_LL, hookProc, Native.GetModuleHandle(null), 0);
            watch.Start();
        }

        private async Task BuildWallpapers()
        {
            // After an Explorer restart these windows are already gone with the old desktop; just let them go.
            foreach (var w in walls) { try { w.Close(); w.Dispose(); } catch (Exception) { } }
            walls.Clear();
            if (!Desktop.Find())
            {
                Diagnostics.Write("找不到桌面层，未创建壁纸窗口");
                tray.ShowBalloonTip(8000, "半亩方塘", "没找到资源管理器的桌面层，池塘没能铺上去。右键锦鲤图标 → 诊断日志…，把日志发回来。", ToolTipIcon.Warning);
                return;
            }
            Diagnostics.Write("桌面层：\r\n" + Desktop.Report);
            int failed = 0;
            foreach (var screen in Screen.AllScreens)
            {
                var wall = new WallpaperForm(screen);
                if (await wall.Start(env, OnSave, OnProcessFailed)) walls.Add(wall);
                else { failed++; try { wall.Dispose(); } catch (Exception) { } }
            }
            if (failed > 0)
            {
                Diagnostics.Write($"有 {failed} 块屏幕未能挂载（共 {Screen.AllScreens.Length} 块）");
                tray.ShowBalloonTip(8000, "半亩方塘", "有屏幕没能铺上池塘。右键锦鲤图标 → 诊断日志…，可以复制或上传日志。", ToolTipIcon.Warning);
            }
            UpdateVisibility();
        }

        // Screens changed, or Explorer restarted and took the desktop layers (and our wallpapers) with it.
        private async void Rebuild(int delay)
        {
            if (rebuilding || env == null) return;
            rebuilding = true;
            await Task.Delay(delay);
            try { await BuildWallpapers(); }
            catch (Exception ex) { Report("桌面壁纸重建失败", ex); }
            finally { rebuilding = false; }
        }

        // A WebView2 process went away. A renderer that crashed (GPU reset, out of memory) can be reloaded in place, but a
        // browser process that was terminated from outside cannot: something else killed it and there is nothing left to
        // reload. Installing or uninstalling any Edge-family product does exactly that — its installer replaces the WebView2
        // runtime and stops every msedgewebview2 process on the machine to release the DLL locks, so the pond would vanish
        // silently and never come back. Rebuilding every screen covers both kinds, and any number of lost views at once.
        private void OnProcessFailed(WebView2 view, CoreWebView2ProcessFailedKind kind)
        {
            Note($"WebView2 进程失败：{kind}");
            if (kind != CoreWebView2ProcessFailedKind.BrowserProcessExited) return;
            Rebuild(200);
        }

        // Nothing fails loudly once a WebView2 process is gone: the windows stay on screen showing an empty pond. The watch
        // timer already ticks every second, so a peek at the wallpapers costs nothing and covers the case where the host was
        // killed outright and ProcessFailed never arrived. OpenWindow is one-shot: while it is filling a view in, CoreWebView2
        // is still null, which would otherwise read as a lost pond and rebuild the desktop for nothing.
        private bool AnyWallpaperLost()
        {
            if (rebuilding || opening || walls.Count == 0) return false;
            foreach (var w in walls) if (w.View?.CoreWebView2 == null) return true;
            return window != null && !window.IsDisposed && window.View?.CoreWebView2 == null;
        }

        private IEnumerable<WebView2> Views => walls.Select(w => w.View).Concat(new[] { window?.View }).Where(v => v?.CoreWebView2 != null);

        // A page saved the pond: hand the same save to every other page, and note the weather for the menu.
        private void OnSave(WebView2 from, string json)
        {
            string call = "window.__pondSync&&__pondSync(" + PondPage.JsString(json) + ")";
            foreach (var v in Views) if (v != from) _ = v.CoreWebView2.ExecuteScriptAsync(call);
            var w = Regex.Match(json, "\"weather\":\"(\\w+)\"");
            if (w.Success) weather = w.Groups[1].Value;
            var b = Regex.Match(json, "\"background\":\"(\\w+)\"");
            if (b.Success) season = b.Groups[1].Value;
            var n = Regex.Match(json, "\"night\":(true|false)");
            if (n.Success) night = n.Groups[1].Value == "true";
            var s = Regex.Match(json, "\"soundOn\":(true|false)");
            if (s.Success) soundOn = s.Groups[1].Value == "true";
        }

        // A menu command goes to one page (the interactive window if open); its save carries the change to the others.
        private void Command(string options)
        {
            var target = window?.View?.CoreWebView2 != null ? window.View : walls.Select(w => w.View).FirstOrDefault(v => v?.CoreWebView2 != null);
            if (target != null) _ = target.CoreWebView2.ExecuteScriptAsync($"window.pondControl&&pondControl.set({options})");
        }

        private static void SetPaused(WallpaperForm wall, bool paused)
        {
            if (wall.View?.CoreWebView2 == null || wall.Paused == paused) return;
            wall.Paused = paused;
            _ = wall.View.CoreWebView2.ExecuteScriptAsync(paused ? "window.pondControl&&pondControl.pause(true)" : "window.pondControl&&pondControl.pause(false)");
        }

        // Each screen's pond rests while nobody can see it: a maximised or full-screen app over it, or the session locked.
        private void UpdateVisibility()
        {
            IntPtr fg = Native.GetForegroundWindow();
            IntPtr covering = IntPtr.Zero;
            if (fg != IntPtr.Zero && Native.IsWindowVisible(fg) && !IsShell(fg) && Native.GetWindowRect(fg, out var r))
            {
                var mi = new Native.MONITORINFO { cbSize = System.Runtime.InteropServices.Marshal.SizeOf(typeof(Native.MONITORINFO)) };
                Native.GetMonitorInfo(Native.MonitorFromWindow(fg, Native.MONITOR_DEFAULTTONEAREST), ref mi);
                bool full = r.Left <= mi.rcMonitor.Left && r.Top <= mi.rcMonitor.Top && r.Right >= mi.rcMonitor.Right && r.Bottom >= mi.rcMonitor.Bottom;
                if (full || Native.IsZoomed(fg)) covering = fg;
            }
            foreach (var w in walls)
            {
                bool coveredHere = covering != IntPtr.Zero && Screen.FromHandle(covering).DeviceName == w.Screen.DeviceName;
                w.SetHidden(locked || coveredHere);
                SetPaused(w, userPaused);
            }
        }

        private static bool IsShell(IntPtr hwnd)
        {
            string c = Native.ClassOf(hwnd);
            return c == "Progman" || c == "WorkerW" || c == "Shell_TrayWnd" || c == "Shell_SecondaryTrayWnd" || c == "SysListView32";
        }

        // A click on the desktop itself (not on an app window) that did not move: the koi come for food there.
        // The desktop's icon layer gets the real click; the hook only watches and never swallows anything.
        private IntPtr OnMouse(int code, IntPtr wParam, IntPtr lParam)
        {
            if (code >= 0)
            {
                var m = (Native.MSLLHOOKSTRUCT)System.Runtime.InteropServices.Marshal.PtrToStructure(lParam, typeof(Native.MSLLHOOKSTRUCT));
                int msg = wParam.ToInt32();
                if (msg == Native.WM_LBUTTONDOWN) { downAt = m.pt; downTime = m.time; }
                else if (msg == Native.WM_LBUTTONUP && m.time - downTime < 350 && Math.Abs(m.pt.X - downAt.X) < 6 && Math.Abs(m.pt.Y - downAt.Y) < 6)
                {
                    var pt = m.pt;
                    MainThread(() => TapIfDesktop(pt));
                }
            }
            return Native.CallNextHookEx(hook, code, wParam, lParam);
        }

        private void TapIfDesktop(Native.POINT pt)
        {
            IntPtr under = Native.WindowFromPoint(pt);
            string c = Native.ClassOf(under);
            bool desktop = c == "SysListView32" && Native.ClassOf(Native.GetParent(under)) == "SHELLDLL_DefView" || c == "SHELLDLL_DefView" || c == "WorkerW" || c == "Progman";
            if (!desktop) return;
            var p = new Point(pt.X, pt.Y);
            walls.FirstOrDefault(w => w.Screen.Bounds.Contains(p))?.Tap(p);
        }

        private void MainThread(Action a)
        {
            if (walls.Count > 0 && walls[0].IsHandleCreated) walls[0].BeginInvoke(a);
        }

        // Something went wrong: keep the details in %LOCALAPPDATA%\SkyPond\error.log and say where they are.
        private static void Report(string what, Exception ex)
        {
            string dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "SkyPond"), log = Path.Combine(dir, "error.log");
            try { Directory.CreateDirectory(dir); File.AppendAllText(log, $"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] {what} (Windows {Environment.OSVersion.Version})\r\n{ex}\r\n\r\n"); } catch (Exception) { }
            MessageBox.Show($"{what}：{ex.Message}\n\n详细信息已记录在：\n{log}", "半亩方塘", MessageBoxButtons.OK, MessageBoxIcon.Warning);
        }

        /// <summary>Records something worth knowing without interrupting anyone: a lost WebView2 process is recovered on its
        /// own, so a dialog for it would be noise, but it still belongs in the log — a pond that silently stopped drawing once
        /// would otherwise leave nothing behind to diagnose.</summary>
        private static void Note(string what)
        {
            string dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "SkyPond"), log = Path.Combine(dir, "error.log");
            try { Directory.CreateDirectory(dir); File.AppendAllText(log, $"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] {what} (Windows {Environment.OSVersion.Version})\r\n\r\n"); } catch (Exception) { }
        }

        // ---------- tray ----------
        private void BuildTray()
        {
            tray.Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            tray.Text = AppInfo.Title;
            var menu = new ContextMenuStrip();
            menu.Items.Add(new ToolStripMenuItem(AppInfo.Title) { Enabled = false });
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add("打开交互窗口", null, (s, e) => OpenWindow());

            // 桌面参数先给能直接改的：季节、昼夜、天气在托盘里就能换，不必开窗口；窗口开着会跟着同步。
            // 其余细项（雨雪量、此刻此地、锦鲤与声音）从子菜单直接跳到对应面板。
            var settingsMenu = new ToolStripMenuItem("设置");
            var seasonMenu = new ToolStripMenuItem("季节");
            foreach (var (name, value) in new[] { ("春 · 新荷", "spring"), ("夏 · 蝉鸣", "summer"), ("秋 · 残荷", "autumn"), ("冬 · 静雪", "winter") })
                seasonMenu.DropDownItems.Add(new ToolStripMenuItem(name, null, (s, e) => { season = value; Command($"{{season:'{value}'}}"); }) { Tag = value });
            settingsMenu.DropDownItems.Add(seasonMenu);
            var lightMenu = new ToolStripMenuItem("昼夜");
            foreach (var (name, isNight) in new[] { ("昼 · 四时", false), ("夜 · 月下观鱼", true) })
                lightMenu.DropDownItems.Add(new ToolStripMenuItem(name, null, (s, e) => { night = isNight; Command(night ? "{night:true}" : "{night:false}"); }) { Tag = isNight });
            settingsMenu.DropDownItems.Add(lightMenu);
            var weatherMenu = new ToolStripMenuItem("天象");
            foreach (var (name, value) in new[] { ("晴日", "sunny"), ("多云", "cloudy"), ("下雨", "rain"), ("落雪", "snow") })
                weatherMenu.DropDownItems.Add(new ToolStripMenuItem(name, null, (s, e) => { weather = value; Command($"{{weather:'{value}'}}"); }) { Tag = value });
            settingsMenu.DropDownItems.Add(weatherMenu);
            settingsMenu.DropDownItems.Add(new ToolStripSeparator());
            settingsMenu.DropDownItems.Add(new ToolStripMenuItem("四时与位置", null, (s, e) => OpenWindow("weather")) { ToolTipText = "在交互窗口里打开「四时」面板" });
            settingsMenu.DropDownItems.Add(new ToolStripMenuItem("池塘设置", null, (s, e) => OpenWindow("settings")) { ToolTipText = "在交互窗口里打开「池塘设置」面板" });
            menu.Items.Add(settingsMenu);

            var pause = new ToolStripMenuItem("暂停壁纸动画", null, (s, e) => { userPaused = !userPaused; UpdateVisibility(); });
            menu.Items.Add(pause);
            // The wallpaper pages have no controls of their own, so sound is switched from here (or the window's bottom bar).
            soundItem = new ToolStripMenuItem("声音", null, (s, e) => { soundOn = !soundOn; Command(soundOn ? "{soundOn:true}" : "{soundOn:false}"); });
            menu.Items.Add(soundItem);
            menu.Items.Add("重载桌面壁纸", null, (s, e) => Rebuild(0));
            menu.Items.Add("诊断日志…", null, (s, e) => new DiagnosticsForm().ShowDialog());
            ToolStripMenuItem startup = null;
            startup = new ToolStripMenuItem("开机时启动", null, (s, e) =>
            {
                // 勾选=真正会生效；未注册或被系统禁用时点击都是「重新启用」，只有已启用时点击才关闭。
                SetStartup(IsStartup() != StartupState.Enabled);
                RefreshStartupItem(startup);
            });
            menu.Items.Add(startup);
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add("退出半亩方塘", null, (s, e) => Quit());
            menu.Opening += (s, e) =>
            {
                foreach (ToolStripItem i in seasonMenu.DropDownItems) if (i is ToolStripMenuItem mi && mi.Tag is string v) mi.Checked = v == season;
                foreach (ToolStripItem i in weatherMenu.DropDownItems) if (i is ToolStripMenuItem mi && mi.Tag is string v) mi.Checked = v == weather;
                foreach (ToolStripItem i in lightMenu.DropDownItems) if (i is ToolStripMenuItem mi && mi.Tag is bool n) mi.Checked = n == night;
                pause.Checked = userPaused; RefreshStartupItem(startup); soundItem.Checked = soundOn;
            };
            tray.ContextMenuStrip = menu;
            tray.DoubleClick += (s, e) => OpenWindow();
            tray.Visible = true;
        }

        public void OpenWindow() => OpenWindow(null);

        /// <summary>Opens the pond's controls, or brings the open window forward; <paramref name="panel"/>
        /// ("fish" / "weather" / "settings") jumps straight to that panel.</summary>
        public async void OpenWindow(string panel)
        {
            if (env == null) return;
            if (window != null && !window.IsDisposed)
            {
                if (window.WindowState == FormWindowState.Minimized) window.WindowState = FormWindowState.Normal;
                window.Activate();
                InteractiveForm.OpenPanel(window.View?.CoreWebView2, panel);
                return;
            }
            var form = new InteractiveForm();
            window = form;
            form.FormClosed += (s, e) => { if (ReferenceEquals(window, form)) window = null; };
            opening = true;
            try { await form.Start(env, OnSave, OnProcessFailed, panel); }
            finally { opening = false; }
        }

        // 三态：未注册（Run 里没有值）/ 已启用（Run 有值且批准状态为启用或无批准记录）/ 被系统禁用（Run 有值但 StartupApproved 标为禁用）。
        private static StartupState IsStartup() => Startup.ReadState();

        // 托盘菜单文案与勾选：只有「已启用」才打勾；被任务管理器禁用时把原因写进菜单项，让人一眼看懂。
        private void RefreshStartupItem(ToolStripMenuItem item)
        {
            var state = IsStartup();
            item.Checked = state == StartupState.Enabled;
            item.Text = state == StartupState.DisabledBySystem
                ? "开机时启动（已被 Windows 启动项管理禁用，点此重新启用）"
                : "开机时启动";
        }

        // F3：写入整体容错。失败只记异常类型与 Message（Diagnostics 会再脱敏），并弹托盘气泡，安全软件拦截时能看见。
        private void SetStartup(bool on)
        {
            try
            {
                if (on) Startup.Enable();
                else Startup.Disable();
                Diagnostics.Write(on ? "开机自启：已写入 Run 与 StartupApproved 启用标记" : "开机自启：已移除 Run 与 StartupApproved 标记");
            }
            catch (Exception ex)
            {
                Diagnostics.Write("开机启动写入失败：" + ex.GetType().Name + "：" + ex.Message);
                try { tray.ShowBalloonTip(8000, "半亩方塘", "开机启动设置失败，可能被安全软件拦截。可稍后重试，或在任务管理器「启动应用」里检查。", ToolTipIcon.Error); } catch (Exception) { }
            }
        }

        // F2：启动时兜底检查旧值名与失效路径，只记录+提示，绝不静默删除注册表值。
        private void CheckStartupHealth()
        {
            try
            {
                var snap = Startup.Snapshot();
                if (snap.State == StartupState.DisabledBySystem)
                {
                    Diagnostics.Write("开机自启：Run 项存在，但 StartupApproved 标记为禁用（任务管理器禁用）");
                    tray.ShowBalloonTip(8000, "半亩方塘", "开机启动被 Windows 启动项管理禁用了。右键锦鲤图标 →「开机时启动」可重新启用。", ToolTipIcon.Warning);
                }
                if (snap.OldNamePresent || (snap.RunPresent && !snap.RunTargetExists))
                {
                    Diagnostics.Write("开机自启：检测到旧值名或失效目标（仅提示，不自动删除）");
                    tray.ShowBalloonTip(8000, "半亩方塘", "检测到旧版开机启动项指向已失效路径，可在托盘菜单重新勾选「开机时启动」修复。", ToolTipIcon.Warning);
                }
            }
            catch (Exception ex)
            {
                Diagnostics.Write("开机自启检查失败：" + ex.GetType().Name + "：" + ex.Message);
            }
        }

        // F5：启动时自愈失效的自有 Run 路径。朋友机器的实证：首次在压缩包/临时目录里双击运行、之后把文件夹挪走，
        // Run 值仍记旧路径，重启时系统找不到 exe 就跳过，但任务管理器「启动应用」不校验路径、仍显示「已启用」。
        // 检测到失效才改写；改写后再走一次 F1 的 Enable 确保规范项批准为启用；失败（权限/安全软件）走 F3 同款日志+错误气泡。
        private void RepairStartupPath()
        {
            try
            {
                var repaired = Startup.RepairStaleRunPaths();
                if (repaired.Count == 0) return;
                Startup.Enable();
                Diagnostics.Write("开机自启自愈完成：已修复 " + string.Join("、", repaired) + "，并确认启用状态");
                try { tray.ShowBalloonTip(8000, "半亩方塘", "检测到开机启动项指向无效路径，已自动修复。", ToolTipIcon.Info); } catch (Exception) { }
            }
            catch (Exception ex)
            {
                Diagnostics.Write("开机自启自愈失败：" + ex.GetType().Name + "：" + ex.Message);
                try { tray.ShowBalloonTip(8000, "半亩方塘", "开机启动项自动修复失败，可能被安全软件拦截；可在托盘菜单重新勾选「开机时启动」。", ToolTipIcon.Error); } catch (Exception) { }
            }
        }

        private void Quit()
        {
            if (quitting) return;
            quitting = true;
            watch.Stop();
            if (hook != IntPtr.Zero) Native.UnhookWindowsHookEx(hook);
            tray.Visible = false;
            window?.Close();
            foreach (var w in walls) { try { w.Close(); } catch (Exception) { } }
            Desktop.Refresh();
            shell.DestroyHandle();
            ExitThread();
        }
    }

    internal enum StartupState { Unregistered, Enabled, DisabledBySystem }

    internal sealed class StartupSnapshot
    {
        public bool RunPresent, OldNamePresent, RunTargetExists, OldTargetExists;
        public string RunCommand, OldCommand, ApprovedRun, ApprovedOld;
        public StartupState State;
        public List<string> FolderUser = new List<string>();
        public List<string> FolderCommon = new List<string>();
        public List<string> ApprovedFolder = new List<string>();
        public List<string> Tasks = new List<string>();
    }

    // 开机自启的注册表 / 启动文件夹 / 计划任务读写集中在这里；字节解码、路径提取、目标判定都是不碰 UI 的纯函数，
    // 与 tests/startup-autostart.test.cjs 里的 Node 同构实现一一对应，便于在没有 Windows 的 Linux 上核对编码与映射。
    internal static class Startup
    {
        // StartupApproved\Run 的 12 字节：首 4 字节为小端标志（2=启用，3=禁用），后 8 字节为 FILETIME（这里写 0）。
        public static readonly byte[] EnabledBytes = { 0x02, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00 };
        public static readonly byte[] DisabledBytes = { 0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00 };

        public static string DecodeApproval(byte[] bytes)
        {
            if (bytes == null || bytes.Length < 1) return "none";
            uint flags = bytes.Length >= 4 ? BitConverter.ToUInt32(bytes, 0) : bytes[0];
            if (flags == 3) return "disabled";
            if (flags == 2) return "enabled";
            return "unknown";
        }

        // Run 值形如 "C:\...\SkyPond.exe"（带引号、无参数）；提取引号内路径，无引号时取第一个空白前的 token。
        public static string ExtractExePath(string command)
        {
            if (string.IsNullOrWhiteSpace(command)) return null;
            string s = command.Trim();
            if (s.StartsWith("\""))
            {
                int end = s.IndexOf('"', 1);
                if (end > 1) return s.Substring(1, end - 1);
            }
            int sp = s.IndexOfAny(new[] { ' ', '\t' });
            return sp < 0 ? s : s.Substring(0, sp);
        }

        public static bool TargetExists(string command)
        {
            string path = ExtractExePath(command);
            return !string.IsNullOrEmpty(path) && File.Exists(path);
        }

        // F5 纯函数：只做字符串层面的 exe 路径有效性判断（不碰文件系统），便于在无 Windows 的 Node 单测里同构覆盖。
        public static bool IsPlausibleExePath(string path)
        {
            if (string.IsNullOrWhiteSpace(path)) return false;
            string p = path.Trim();
            if (p.Length < 4 || p.IndexOfAny(Path.GetInvalidPathChars()) >= 0) return false;
            if (!p.EndsWith(".exe", StringComparison.OrdinalIgnoreCase)) return false;
            try { if (!Path.IsPathRooted(p)) return false; } catch { return false; }
            return true;
        }

        // F5 纯判定：某个自有 Run 值是否需要自愈。targetExists/currentExists 由调用方用 File.Exists 实测后传入，
        // 判定本身不碰注册表/文件系统：值非空、旧目标已不存在、当前 exe 路径有效，三者同时成立才改写。
        public static bool ShouldRepairRunPath(string runCommand, bool targetExists, bool currentExists)
        {
            if (string.IsNullOrWhiteSpace(runCommand)) return false;
            if (targetExists) return false;
            if (!currentExists) return false;
            return true;
        }

        // F5：自愈失效的自有 Run 启动项路径。只遍历 SkyPond 与历史值名 BichiKoiPond 这两个我们自己的值名，
        // 绝不枚举/触碰其他程序的 Run 值；命中则把该值原地改写为当前 exe 绝对路径（保持「带引号、无参数」写法），
        // 并为该值名补写与 F1 相同的 02 启用批准字节。返回被修复的值名列表，供调用方再走一次 Enable 与气泡。
        public static List<string> RepairStaleRunPaths()
        {
            var repaired = new List<string>();
            string currentExe = Application.ExecutablePath;
            bool currentExists = IsPlausibleExePath(currentExe) && File.Exists(currentExe);
            string[] ourNames = { PondApp.RunName, PondApp.OldRunName };
            using (var run = Registry.CurrentUser.OpenSubKey(PondApp.RunKey, true))
            {
                if (run == null) return repaired;
                foreach (string name in ourNames)
                {
                    string command = run.GetValue(name) as string;
                    if (!ShouldRepairRunPath(command, TargetExists(command), currentExists)) continue;
                    string oldPath = ExtractExePath(command);
                    run.SetValue(name, "\"" + currentExe + "\"", RegistryValueKind.String);
                    using (var approved = Registry.CurrentUser.CreateSubKey(PondApp.ApprovedRunKey))
                        if (approved != null) approved.SetValue(name, EnabledBytes, RegistryValueKind.Binary);
                    repaired.Add(name);
                    Diagnostics.Write("开机自启自愈：Run 值 " + name + " 原目标失效（" + (string.IsNullOrEmpty(oldPath) ? "(空)" : oldPath)
                        + "），已改写为当前程序路径 " + currentExe);
                }
            }
            return repaired;
        }

        public static StartupState ReadState()
        {
            string command = null;
            using (var run = Registry.CurrentUser.OpenSubKey(PondApp.RunKey))
                if (run != null) command = run.GetValue(PondApp.RunName) as string;
            if (string.IsNullOrEmpty(command)) return StartupState.Unregistered;
            byte[] approved = null;
            using (var key = Registry.CurrentUser.OpenSubKey(PondApp.ApprovedRunKey))
                if (key != null) approved = key.GetValue(PondApp.RunName) as byte[];
            // 没有批准记录时 Windows 默认视为启用；只有明确标成 3 才是被任务管理器禁用。
            return DecodeApproval(approved) == "disabled" ? StartupState.DisabledBySystem : StartupState.Enabled;
        }

        // 开启：写 Run（带引号绝对路径、无参数）+ 显式写 StartupApproved 启用字节；键不存在时 CreateSubKey 容错创建。
        public static void Enable()
        {
            using (var run = Registry.CurrentUser.CreateSubKey(PondApp.RunKey))
            {
                if (run == null) throw new InvalidOperationException("无法打开 Run 注册表键");
                run.SetValue(PondApp.RunName, "\"" + Application.ExecutablePath + "\"", RegistryValueKind.String);
            }
            using (var approved = Registry.CurrentUser.CreateSubKey(PondApp.ApprovedRunKey))
            {
                if (approved == null) throw new InvalidOperationException("无法打开 StartupApproved\\Run 注册表键");
                approved.SetValue(PondApp.RunName, EnabledBytes, RegistryValueKind.Binary);
            }
        }

        // 关闭：删 Run 值，并删对应的批准值（不写 03）。理由：托盘勾选是「注册 / 取消注册」语义，取消时连批准记录
        // 一起清掉，避免留下 Run 已不存在却仍标「已禁用」的孤儿项；任务管理器里的「禁用」（保留 Run、写 03）由
        // ReadState 识别为 DisabledBySystem，用户在托盘重新勾选即写回 02 修复。
        public static void Disable()
        {
            using (var run = Registry.CurrentUser.OpenSubKey(PondApp.RunKey, true))
                if (run != null) run.DeleteValue(PondApp.RunName, false);
            using (var approved = Registry.CurrentUser.OpenSubKey(PondApp.ApprovedRunKey, true))
                if (approved != null) approved.DeleteValue(PondApp.RunName, false);
        }

        public static StartupSnapshot Snapshot()
        {
            var snap = new StartupSnapshot { State = ReadState() };
            using (var run = Registry.CurrentUser.OpenSubKey(PondApp.RunKey))
            {
                if (run != null)
                {
                    snap.RunCommand = run.GetValue(PondApp.RunName) as string;
                    snap.OldCommand = run.GetValue(PondApp.OldRunName) as string;
                }
            }
            snap.RunPresent = !string.IsNullOrEmpty(snap.RunCommand);
            snap.OldNamePresent = !string.IsNullOrEmpty(snap.OldCommand);
            snap.RunTargetExists = snap.RunPresent && TargetExists(snap.RunCommand);
            snap.OldTargetExists = snap.OldNamePresent && TargetExists(snap.OldCommand);
            using (var key = Registry.CurrentUser.OpenSubKey(PondApp.ApprovedRunKey))
            {
                if (key != null)
                {
                    snap.ApprovedRun = DecodeApproval(key.GetValue(PondApp.RunName) as byte[]);
                    snap.ApprovedOld = DecodeApproval(key.GetValue(PondApp.OldRunName) as byte[]);
                }
            }
            snap.FolderUser = ListStartupFolder(Environment.GetFolderPath(Environment.SpecialFolder.Startup));
            snap.FolderCommon = ListStartupFolder(Environment.GetFolderPath(Environment.SpecialFolder.CommonStartup));
            snap.ApprovedFolder = ListApprovedFolder();
            snap.Tasks = FindScheduledTasks();
            return snap;
        }

        private static List<string> ListStartupFolder(string folder)
        {
            var hits = new List<string>();
            string[] files;
            try { files = Directory.Exists(folder) ? Directory.GetFiles(folder) : new string[0]; }
            catch { return hits; }
            foreach (var f in files)
            {
                string name = Path.GetFileName(f);
                if (name.IndexOf("SkyPond", StringComparison.OrdinalIgnoreCase) >= 0 ||
                    name.IndexOf("BichiKoiPond", StringComparison.OrdinalIgnoreCase) >= 0)
                    hits.Add(name);
            }
            return hits;
        }

        // StartupApproved\StartupFolder 下的值名是启动文件夹里的快捷方式文件名（如 SkyPond.lnk），逐个解码相关项。
        private static List<string> ListApprovedFolder()
        {
            var hits = new List<string>();
            try
            {
                using (var key = Registry.CurrentUser.OpenSubKey(PondApp.ApprovedFolderKey))
                {
                    if (key == null) return hits;
                    foreach (var name in key.GetValueNames())
                    {
                        if (name.IndexOf("SkyPond", StringComparison.OrdinalIgnoreCase) < 0 &&
                            name.IndexOf("BichiKoiPond", StringComparison.OrdinalIgnoreCase) < 0) continue;
                        hits.Add(name + "：" + DecodeApproval(key.GetValue(name) as byte[]));
                    }
                }
            }
            catch { }
            return hits;
        }

        // 只读查询计划任务里是否有 SkyPond / BichiKoiPond 相关项；查询失败不影响诊断报告。
        private static List<string> FindScheduledTasks()
        {
            var hits = new List<string>();
            try
            {
                var psi = new ProcessStartInfo("schtasks.exe", "/query /fo csv /nh")
                {
                    RedirectStandardOutput = true,
                    UseShellExecute = false,
                    CreateNoWindow = true,
                    StandardOutputEncoding = System.Text.Encoding.UTF8
                };
                using (var p = Process.Start(psi))
                {
                    if (p == null) return hits;
                    string output = p.StandardOutput.ReadToEnd();
                    if (!p.WaitForExit(5000)) { try { p.Kill(); } catch { } }
                    foreach (var line in output.Split('\n'))
                    {
                        if (line.IndexOf("SkyPond", StringComparison.OrdinalIgnoreCase) < 0 &&
                            line.IndexOf("BichiKoiPond", StringComparison.OrdinalIgnoreCase) < 0) continue;
                        string name = line.Trim().TrimStart('"').Split('"')[0];
                        if (!string.IsNullOrWhiteSpace(name)) hits.Add(name);
                    }
                }
            }
            catch { }
            return hits;
        }
    }

    /// <summary>A hidden window that hears Explorer restarting (TaskbarCreated), after which the desktop layers are new.</summary>
    internal sealed class ShellWatcher : NativeWindow
    {
        private readonly uint taskbarCreated = Native.RegisterWindowMessage("TaskbarCreated");
        private readonly Action onRestart;
        public ShellWatcher(Action onRestart) { this.onRestart = onRestart; CreateHandle(new CreateParams()); }
        protected override void WndProc(ref Message m)
        {
            if (taskbarCreated != 0 && (uint)m.Msg == taskbarCreated) onRestart();
            base.WndProc(ref m);
        }
    }
}
