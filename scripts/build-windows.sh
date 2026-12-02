#!/usr/bin/env bash
# 半亩方塘 · build the Windows desktop-wallpaper app into dist/SkyPond-$VERSION-Windows.zip.
# Needs the .NET SDK (8 or later; builds on Linux/Windows): https://dot.net — or set DOTNET to its path.
# The app targets .NET Framework 4.8 and WebView2, both already part of Windows 10/11, so nothing else is installed.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
command -v node >/dev/null 2>&1 || { echo "✗ node not found — version.json 需要 node 读取"; exit 1; }
DOTNET="${DOTNET:-$(command -v dotnet || echo "$HOME/.dotnet/dotnet")}"
# 版本号只有 version.json 一处来源，这里读出来注入编译参数。
VERSION="$(node "$ROOT/scripts/version.mjs" version)"
FILE_VERSION="$(node "$ROOT/scripts/version.mjs" windows.fileVersion)"
MANIFEST_VERSION="$(node "$ROOT/scripts/version.mjs" windows.manifestVersion)"
PROJ="$ROOT/native/windows"
OUT="$ROOT/build/windows/SkyPond"
ZIP="$ROOT/dist/SkyPond-$VERSION-Windows.zip"
export DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_NOLOGO=1
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

if command -v sips >/dev/null 2>&1; then
echo "▸ Generating the icon…"
# The rounded pond tile from assets/app-icon.png, at every size Windows asks for, packed as PNG-in-ICO.
sips -c 824 824 "$ROOT/assets/app-icon.png" --out "$WORK/tile.png" >/dev/null
for s in 16 20 24 32 40 48 64 96 128 256; do sips -z $s $s "$WORK/tile.png" --out "$WORK/$s.png" >/dev/null; done
python3 - "$WORK" "$PROJ/AppIcon.ico" <<'PY'
import struct, sys
work, out = sys.argv[1], sys.argv[2]
sizes = [16, 20, 24, 32, 40, 48, 64, 96, 128, 256]
pngs = [open(f"{work}/{s}.png", "rb").read() for s in sizes]
head = struct.pack("<HHH", 0, 1, len(sizes))
offset, entries = 6 + 16 * len(sizes), b""
for s, data in zip(sizes, pngs):
    entries += struct.pack("<BBBBHHII", s % 256, s % 256, 0, 0, 1, 32, len(data), offset)
    offset += len(data)
open(out, "wb").write(head + entries + b"".join(pngs))
PY
else
# sips is macOS-only. On Linux/Windows reuse the committed .ico so the build still runs.
echo "▸ sips not found — reusing $PROJ/AppIcon.ico"
[[ -f "$PROJ/AppIcon.ico" ]] || { echo "✗ AppIcon.ico missing and sips unavailable"; exit 1; }
fi

echo "▸ Building (.NET Framework 4.8 + WebView2)…"
# 清单里的 assemblyIdentity 版本在临时副本里替换，仓库里的 app.manifest 保持可读的兜底值。
sed "s/<assemblyIdentity version=\"[^\"]*\"/<assemblyIdentity version=\"$MANIFEST_VERSION\"/" "$PROJ/app.manifest" > "$WORK/app.manifest"
rm -rf "$OUT"
"$DOTNET" publish "$PROJ/SkyPond.csproj" -c Release -o "$OUT" --nologo -v quiet \
  -p:Version="$VERSION" -p:FileVersion="$FILE_VERSION" -p:AssemblyVersion="$VERSION" -p:ApplicationManifest="$WORK/app.manifest"
rm -f "$OUT"/*.pdb "$OUT"/*.xml
# Only the WebView2 loaders Windows can use: x64, x86 and ARM64.
if [[ -d "$OUT/runtimes" ]]; then
  find "$OUT/runtimes" -mindepth 1 -maxdepth 1 ! -name 'win-x64' ! -name 'win-x86' ! -name 'win-arm64' -exec rm -rf {} +
fi

cat > "$OUT/README.txt" <<'TXT'
半亩方塘 · Windows 桌面动态壁纸
版本：__VERSION__

三步装好
1. 把整个 zip 解压成一个文件夹（不要只把 exe 或某个文件单独拿出来）
2. 直接双击 SkyPond.exe；不要从管理员终端或“以管理员身份运行”的快捷方式启动
3. 首次运行时 Windows 可能提示“已保护你的电脑”，这是未签名程序的正常提示，
   点“更多信息 → 仍要运行”即可。介意的可以先用 SHA256SUMS.txt 核对文件再运行。

用法
· 池塘铺满每块屏幕的桌面背景，位于桌面图标之下，不影响正常使用桌面。
· 顶部日期下方显示当前节气，节气当天会有一行短文案和轻微色调；不改变四季与天象。
· 天气卡底部的「今日 · …」是每日寄语：按日期固定，点一下可换一句，次日自动回到当天的原句。
· 在桌面空白处轻点一下：锦鲤游过来抢食。
· 任务栏通知区域的锦鲤图标（右键）：打开交互窗口；「设置」里能直接换季节、昼夜与天象
  （改完桌面立刻生效，不必开窗口），也能跳到「四时与位置」「池塘设置」面板；
  另有暂停壁纸动画、重载、开机时启动、退出。双击图标也可打开交互窗口。
· 被最大化或全屏的窗口挡住、或锁屏时，这块屏幕的池塘自动停止绘制，不占用资源。
· 退出后桌面恢复为原来的系统壁纸。
· 双击后只出现空白控件窗口、没有桌面图标时：直接双击 一键修复权限.bat。
  它会自动检查包、清理兼容性标记、按权限层启动并等待壁纸挂载；能修就直接修，
  修不了会给出 E01–E09 错误代码、原因、对应章节（常见问题解决方案.md 第 4.1–4.9 节）
  和反馈日志 zip。不会删除池塘数据，不会自动建账户，也不会静默改 UAC。
· 说明文档只有一份：常见问题解决方案.md，用支持 Markdown 的编辑器或浏览器打开即可；
  配图放在 faq-assets\ 目录，复制整个文件夹后图片才不会丢。
  本版本起，UAC 关闭或内置 Administrator 使整机同为管理员权限时，程序会按同层权限尝试挂载；
  只有“SkyPond 与资源管理器不在同一权限层”的跨层情况才会拒绝启动。
· 没能铺上池塘时不会留下盖住桌面的窗口；右键锦鲤图标 →「诊断日志…」可以复制或上传日志。
· 需要完整解压整个文件夹（web\ 不能少）；只把 exe 单独拖出来会提示缺少 web 目录。

要求：Windows 10 / 11，Microsoft Edge WebView2 运行时（Windows 11 自带；Windows 10 若缺少，
程序会提示并打开下载页）。数据与诊断日志保存在 %LOCALAPPDATA%\SkyPond。
联网：只有勾选「此刻此地」或手动查询城市时，才把城市名或坐标发给 Open-Meteo 取天气和日出日落；
不登录、不统计、不上传池塘内容。不联网也能正常用，只是没有实时天气。
TXT
# Notepad reads UTF-8 without a BOM fine on Windows 10 1903+, but a BOM keeps older builds from guessing wrong.
# 版本行从 version.json 注入，避免 README.txt 里再留一份会漂移的版本号。
# 用「重定向到临时文件再换回」而不是 sed -i：BSD sed（macOS）的 -i 需要额外参数。
sed "s/__VERSION__/$VERSION/" "$OUT/README.txt" > "$WORK/readme-versioned" && mv "$WORK/readme-versioned" "$OUT/README.txt"
printf '\xEF\xBB\xBF' | cat - "$OUT/README.txt" > "$WORK/readme" && mv "$WORK/readme" "$OUT/README.txt"

# Windows 包统一直接双击 SkyPond.exe；这里只放 FAQ、权限修复脚本和对应配图。
for name in "常见问题解决方案.md" "fix-permissions.ps1" "一键修复权限.bat"; do
  if [[ -f "$ROOT/$name" ]]; then cp "$ROOT/$name" "$OUT/$name"; fi
done
if [[ -d "$ROOT/faq-assets" ]]; then cp -R "$ROOT/faq-assets" "$OUT/faq-assets"; fi

echo "▸ Packing…"
mkdir -p "$ROOT/dist"
rm -f "$ZIP"
if command -v zip >/dev/null 2>&1; then
  (cd "$(dirname "$OUT")" && zip -qr -X "$ZIP" "$(basename "$OUT")")
else
  # Git Bash on Windows ships without zip; fall back to PowerShell's Compress-Archive.
  powershell.exe -NoProfile -NonInteractive -Command \
    "Compress-Archive -Path '$(cygpath -w "$OUT")' -DestinationPath '$(cygpath -w "$ZIP")' -CompressionLevel Optimal -Force" >/dev/null
fi
echo "✓ Built $OUT"
echo "✓ Packed $ZIP ($(du -h "$ZIP" | cut -f1))"
