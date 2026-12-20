// 半亩方塘 · 窗口标题/托盘共用的版本展示：版本号由 version.json 经构建参数写入程序集，
// 运行时读取已编译的 FileVersion（如 1.3.6.0 → 1.3.6），不在界面代码里硬编码版本。
using System;
using System.Diagnostics;
using System.Reflection;
using System.Windows.Forms;

namespace SkyPond
{
    internal static class AppInfo
    {
        internal static string Version
        {
            get
            {
                try
                {
                    string fileVersion = FileVersionInfo.GetVersionInfo(Application.ExecutablePath).FileVersion;
                    System.Version parsed;
                    if (!string.IsNullOrWhiteSpace(fileVersion) && System.Version.TryParse(fileVersion.Trim(), out parsed))
                        return Compact(parsed);
                }
                catch (Exception) { }
                return Compact(Assembly.GetExecutingAssembly().GetName().Version);
            }
        }

        internal static string Title
        {
            get
            {
                string version = Version;
                return string.IsNullOrEmpty(version) ? "半亩方塘" : "半亩方塘 v" + version;
            }
        }

        private static string Compact(System.Version version)
        {
            if (version == null || version.Major < 0) return "";
            if (version.Build < 0) return version.Major + "." + version.Minor;
            return version.Revision > 0
                ? version.Major + "." + version.Minor + "." + version.Build + "." + version.Revision
                : version.Major + "." + version.Minor + "." + version.Build;
        }
    }
}