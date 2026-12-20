// 半亩方塘 · the windows that show the pond: one wallpaper per screen (inside the desktop, no controls) and the
// interactive window with all of the pond's controls. Both are the same web page in WebView2, served from the web\
// folder beside the exe under https://pond.local, so storage, weather lookups and WebGL work as in a browser.
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace SkyPond
{
    internal static class PondPage
    {
        public const string Host = "pond.local";
        public static readonly Color Backdrop = Color.FromArgb(0x74, 0x8d, 0x79);
        public static string WebFolder => Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "web");

        /// <summary>A WebView2 showing the pond; <paramref name="mode"/> "wallpaper" hides the page's controls.
        /// <paramref name="onReady"/> runs once the page has loaded, for opening a panel straight away.</summary>
        public static async Task<WebView2> Create(Control parent, CoreWebView2Environment env, string mode, Action<WebView2, string> onSave,
            Action<WebView2, CoreWebView2ProcessFailedKind> onProcessFailed, Action<CoreWebView2> onReady = null)
        {
            var view = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = Backdrop };
            parent.Controls.Add(view);
            await view.EnsureCoreWebView2Async(env);
            var core = view.CoreWebView2;
            core.SetVirtualHostNameToFolderMapping(Host, WebFolder, CoreWebView2HostResourceAccessKind.Allow);
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Settings.IsZoomControlEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.AreBrowserAcceleratorKeysEnabled = mode == null;
            core.Settings.AreDevToolsEnabled = true; // F12 in the interactive window, for checking a machine
            // The pond hands every save to the host, which passes it on to the other pages.
            core.WebMessageReceived += (s, e) => { string json = null; try { json = e.TryGetWebMessageAsString(); } catch (ArgumentException) { } if (json != null) onSave(view, json); };
            // Links out of the pond (the weather service credit) open in the default browser.
            core.NewWindowRequested += (s, e) => { e.Handled = true; OpenInBrowser(e.Uri); };
            core.NavigationStarting += (s, e) =>
            {
                if (!Uri.TryCreate(e.Uri, UriKind.Absolute, out var uri) || uri.Host == Host) return;
                e.Cancel = true; OpenInBrowser(e.Uri);
            };
            // If a WebView2 process dies, let the host decide what to do: a lost renderer can be reloaded in place,
            // but a browser process that was terminated from outside (an Edge WebView2 runtime update, or the
            // uninstaller of an Edge-family product such as Copilot, which kills every msedgewebview2 process to
            // release the DLL locks) has nothing left to reload — that view needs rebuilding from the environment.
            core.ProcessFailed += (s, e) => onProcessFailed(view, e.ProcessFailedKind);
            // The page is ready: the tray's "设置" can now reach into it (and survives an F12 reload).
            if (onReady != null) core.NavigationCompleted += (s, e) => { if (e.IsSuccess) { try { onReady(core); } catch (Exception) { } } };
            core.Navigate($"https://{Host}/index.html" + (mode == null ? "" : "?mode=" + mode));
            return view;
        }

        public static void OpenInBrowser(string url)
        {
            try { Process.Start(new ProcessStartInfo(url) { UseShellExecute = true }); } catch (Exception) { }
        }

        /// <summary>A JavaScript string literal for any text (JSON saves included).</summary>
        public static string JsString(string s)
        {
            var sb = new System.Text.StringBuilder(s.Length + 16).Append('"');
            foreach (char c in s)
            {
                switch (c)
                {
                    case '"': sb.Append("\\\""); break;
                    case '\\': sb.Append("\\\\"); break;
                    case '\n': sb.Append("\\n"); break;
                    case '\r': sb.Append("\\r"); break;
                    case '\u2028': sb.Append("\\u2028"); break;
                    case '\u2029': sb.Append("\\u2029"); break;
                    default: if (c < ' ') sb.Append("\\u").Append(((int)c).ToString("x4")); else sb.Append(c); break;
                }
            }
            return sb.Append('"').ToString();
        }
    }

    /// <summary>The pond as one screen's wallpaper, living in the desktop behind the icons.</summary>
    internal sealed class WallpaperForm : Form
    {
        public Screen Screen { get; }
        public WebView2 View { get; private set; }
        public bool Hidden { get; private set; }

        public WallpaperForm(Screen screen)
        {
            Screen = screen;
            FormBorderStyle = FormBorderStyle.None;
            ShowInTaskbar = false;
            StartPosition = FormStartPosition.Manual;
            Bounds = screen.Bounds;
            BackColor = PondPage.Backdrop;
            AutoScaleMode = AutoScaleMode.None; // sizes are the screen's real pixels, never rescaled
            Text = AppInfo.Title + " Wallpaper";
        }

        /// <summary>Last pause state sent to the page, so it is only told when that changes.</summary>
        public bool? Paused { get; set; }

        // Never take focus from whatever the person is using.
        protected override bool ShowWithoutActivation => true;

        public async Task<bool> Start(CoreWebView2Environment env, Action<WebView2, string> onSave, Action<WebView2, CoreWebView2ProcessFailedKind> onProcessFailed)
        {
            CreateHandle();
            try
            {
                // Once inside the desktop the window's position is relative to its new parent; keep WinForms in agreement.
                Bounds = Desktop.Attach(Handle, Screen.Bounds);
            }
            catch (Exception ex)
            {
                // A window that could not be parented would sit as a plain full-screen form over the desktop icons.
                // Never show it: keep the tray icon and tell the person through the log and a balloon instead.
                Diagnostics.Write("壁纸挂载失败：屏幕 " + Screen.DeviceName, ex);
                Hide();
                return false;
            }
            Show();
            View = await PondPage.Create(this, env, "wallpaper", onSave, onProcessFailed);
            Diagnostics.Write($"壁纸已挂载：屏幕 {Screen.DeviceName}，宿主 0x{Desktop.Host:X}，区域 {Bounds}");
            return true;
        }

        /// <summary>Stops drawing while nobody can see it (a maximised app over it, the screen locked), and back.</summary>
        public void SetHidden(bool hidden)
        {
            if (Hidden == hidden || View?.CoreWebView2 == null) return;
            Hidden = hidden;
            View.Visible = !hidden; // WebView2 throttles a hidden view; the page sees document.hidden and rests
        }

        /// <summary>A tap at a screen point (device px) on this screen's desktop.</summary>
        public void Tap(Point screenPoint)
        {
            if (View?.CoreWebView2 == null) return;
            double k = Native.ScaleOf(Handle);
            double x = (screenPoint.X - Screen.Bounds.Left) / k, y = (screenPoint.Y - Screen.Bounds.Top) / k;
            _ = View.CoreWebView2.ExecuteScriptAsync(FormattableString.Invariant($"window.pondTap&&pondTap({x:0.#},{y:0.#})"));
        }
    }

    /// <summary>The pond with all its controls: feeding, naming koi, weather, sound and settings.</summary>
    internal sealed class InteractiveForm : Form
    {
        public WebView2 View { get; private set; }

        public InteractiveForm()
        {
            Text = AppInfo.Title;
            Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            BackColor = PondPage.Backdrop;
            StartPosition = FormStartPosition.CenterScreen;
            AutoScaleMode = AutoScaleMode.None;
            ClientSize = new Size(LogicalToDeviceUnits(1180), LogicalToDeviceUnits(760));
            MinimumSize = new Size(LogicalToDeviceUnits(440), LogicalToDeviceUnits(600));
        }

        /// <summary>Opens the pond's controls; <paramref name="panel"/> (fish / weather / settings) is opened once the page
        /// has loaded, so the tray can go straight to a panel instead of leaving the person to find it.</summary>
        public async Task Start(CoreWebView2Environment env, Action<WebView2, string> onSave, Action<WebView2, CoreWebView2ProcessFailedKind> onProcessFailed, string panel = null)
        {
            Show();
            View = await PondPage.Create(this, env, null, onSave, onProcessFailed,
                panel == null ? (Action<CoreWebView2>)null : core => OpenPanel(core, panel));
        }

        /// <summary>Asks the loaded page to open one of its panels.</summary>
        public static void OpenPanel(CoreWebView2 core, string panel)
        {
            if (core == null || string.IsNullOrEmpty(panel)) return;
            _ = core.ExecuteScriptAsync("window.pondControl&&pondControl.open(" + PondPage.JsString(panel) + ")");
        }
    }
}
