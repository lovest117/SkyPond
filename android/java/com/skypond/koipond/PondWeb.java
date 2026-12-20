// 半亩方塘 · the pond page in a WebView, shared by the app window and the live wallpaper.
// Every pond page in the process is registered here: when one saves, the save is handed to the others,
// so a koi named in the app is named on the home screen a moment later.
package com.skypond.koipond;

import android.app.WallpaperManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Rect;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

final class PondWeb {
    static final String INDEX = "file:///android_asset/index.html";
    // The pond's own backdrop colour, shown instead of a white flash while the page loads.
    static final int POND = Color.rgb(0x74, 0x8d, 0x79);
    private static final List<WebView> LIVE = new ArrayList<>();
    private static final Handler MAIN = new Handler(Looper.getMainLooper());

    private PondWeb() { }

    /** A WebView showing the pond. mode "wallpaper" hides the page's controls and runs it at a battery-friendly pace. */
    static WebView create(Context context, String mode, WebViewClient client) {
        WebView web = new WebView(context);
        web.setBackgroundColor(POND);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setTextZoom(100); // the layout is designed in px; a large system font size would break the dock
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(client);
        web.addJavascriptInterface(new Host(context.getApplicationContext(), web), "PondHost");
        // 显式安卓信号：App 入口（无 mode）与壁纸入口（mode=wallpaper）都带 android=1，
        // 网页据此只在安卓壳启用紧凑日期时间卡与 App 内自由拖动定位；Windows/普通浏览器/PWA 不命中。
        String url = INDEX + "?android=1" + (mode == null ? "" : "&mode=" + mode);
        web.loadUrl(url);
        LIVE.add(web);
        return web;
    }

    /**
     * 把系统上报的挖孔矩形（屏幕物理像素坐标）转成网页 CSS 变量注入脚本。网页侧 clockCutouts() 读取
     * --cutout-count 与 --cutout-i-x/y/w/h（CSS px，相对视口左上角），据此让时间卡精确避开真实挖孔，
     * 而不是用固定顶部预留把卡片整体挡在下面。rects 为 null/空时只注入 count=0（网页时间卡顶部回退固定 2px、不叠 safe-top）。
     * offsetX/offsetY 为窗口在屏幕中的左上角物理像素（全屏沉浸通常为 0），用于把屏幕坐标换算成视口坐标。
     * App（MainActivity 取 WindowInsets.DisplayCutout.getBoundingRects）与壁纸（经 WindowManager 默认 Display.getCutout）共用。
     */
    static String buildCutoutJs(List<Rect> rects, float density, int offsetX, int offsetY) {
        StringBuilder js = new StringBuilder();
        js.append("(function(e,rs){if(!e)return;var s=e.style;");
        // 先清掉上一次注入的旧挖孔变量，避免挖孔数量变化后残留。
        js.append("for(var i=0;i<24;i++){['x','y','w','h'].forEach(function(k){s.removeProperty('--cutout-'+i+'-'+k);});}");
        js.append("s.setProperty('--cutout-count',String(rs.length));");
        js.append("rs.forEach(function(r,i){");
        js.append("s.setProperty('--cutout-'+i+'-x',r[0]+'px');");
        js.append("s.setProperty('--cutout-'+i+'-y',r[1]+'px');");
        js.append("s.setProperty('--cutout-'+i+'-w',r[2]+'px');");
        js.append("s.setProperty('--cutout-'+i+'-h',r[3]+'px');});");
        js.append("})(document.documentElement,[");
        if (rects != null) {
            boolean first = true;
            for (Rect r : rects) {
                if (r == null || r.width() <= 0 || r.height() <= 0) continue;
                if (!first) js.append(',');
                first = false;
                int x = Math.round((r.left - offsetX) / density);
                int y = Math.round((r.top - offsetY) / density);
                int w = Math.round(r.width() / density);
                int h = Math.round(r.height() / density);
                js.append('[').append(x).append(',').append(y).append(',').append(w).append(',').append(h).append(']');
            }
        }
        js.append("]);");
        return js.toString();
    }

    static void destroy(WebView web) {
        if (web == null) return;
        LIVE.remove(web);
        web.destroy();
    }

    /** 锁屏设置结果回页面：主线程 toast + 调 window.__pondLockResult(ok,msg,meta)；meta 携带桌面连带/还原状态。 */
    static void notifyLockResult(final WebView w, final LockWallpaper.Result r) {
        MAIN.post(() -> {
            if (w != null) Toast.makeText(w.getContext(), r.message, Toast.LENGTH_LONG).show();
            if (w != null) {
                JSONObject meta = new JSONObject();
                try {
                    meta.put("desktopAffected", r.desktopAffected);
                    meta.put("restoredSystem", r.restoredSystem);
                    meta.put("needLiveRestore", r.needLiveRestore);
                    meta.put("manual", r.manual);
                    meta.put("imageUri", r.imageUri == null ? "" : r.imageUri);
                } catch (Exception ignored) { }
                String js = "window.__pondLockResult&&window.__pondLockResult(" + (r.ok ? "true" : "false")
                        + "," + JSONObject.quote(r.message) + "," + meta.toString() + ")";
                w.evaluateJavascript(js, null);
            }
            // 兜底：系统没接受 FLAG_LOCK（锁屏 id 未变）→ 图已存相册，立刻拉起系统「设为壁纸」流程让用户选「锁屏」。
            if (r.manual && r.imageUri != null && MainActivity.current != null) {
                try { MainActivity.current.launchSystemWallpaperForUri(Uri.parse(r.imageUri)); } catch (Throwable ignored) { }
            }
        });
    }

    static boolean isOurWallpaper(Context context) {
        android.app.WallpaperInfo info = WallpaperManager.getInstance(context).getWallpaperInfo();
        return info != null && context.getPackageName().equals(info.getPackageName());
    }

    /** 1.3.1 第十一轮：锁屏是否也被设成了本应用的动态壁纸（vivo 预览页选「锁屏与桌面」后为 true）。 */
    static boolean isOurLockWallpaper(Context context) {
        try {
            WallpaperManager wm = WallpaperManager.getInstance(context);
            android.app.WallpaperInfo lock = wm.getWallpaperInfo(WallpaperManager.FLAG_LOCK);
            if (lock != null) return context.getPackageName().equals(lock.getPackageName());
            // 没有单独的锁屏壁纸时，锁屏沿用系统（桌面）壁纸。vivo 预览页选「锁屏与桌面」写的就是一条系统壁纸
            // （dumpsys: mWhich=3），此时 FLAG_LOCK 查询为 null / 壁纸 id = -1；只要系统壁纸是本应用的动态壁纸，锁屏也是它。
            if (!isOurWallpaper(context)) return false;
            int lockId = -1;
            try { lockId = wm.getWallpaperId(WallpaperManager.FLAG_LOCK); } catch (Throwable ignored) { }
            return lockId <= 0;
        } catch (Throwable t) {
            return false;
        }
    }

    /** Opens the system preview for the pond wallpaper, where one tap sets it (falls back to the wallpaper chooser). */
    static void openWallpaperPicker(Context context) {
        Intent pick = new Intent(WallpaperManager.ACTION_CHANGE_LIVE_WALLPAPER)
                .putExtra(WallpaperManager.EXTRA_LIVE_WALLPAPER_COMPONENT, new ComponentName(context, PondWallpaperService.class))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try { context.startActivity(pick); return; } catch (Exception ignored) { }
        try { context.startActivity(new Intent(WallpaperManager.ACTION_LIVE_WALLPAPER_CHOOSER).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); return; } catch (Exception ignored) { }
        Toast.makeText(context, "请在系统「壁纸」设置中选择动态壁纸「半亩方塘」", Toast.LENGTH_LONG).show();
    }

    /** window.PondHost in the page. Calls arrive on a WebView thread; everything is done on the main thread. */
    static final class Host {
        private final Context context;
        private final WebView owner;

        Host(Context context, WebView owner) { this.context = context; this.owner = owner; }

        @JavascriptInterface
        public void postMessage(String json) {
            final String call = "window.__pondSync&&__pondSync(" + JSONObject.quote(json) + ")";
            MAIN.post(() -> { for (WebView other : new ArrayList<>(LIVE)) if (other != owner) other.evaluateJavascript(call, null); });
        }

        @JavascriptInterface
        public boolean isWallpaperActive() { return isOurWallpaper(context); }

        /** 1.3.3 轻触感：KEYBOARD_TAP 短震（API 3 起可用，框架常量兼容 minSdk 24），performHapticFeedback 跟随系统触感开关；不做强震动、不连续调用。 */
        @JavascriptInterface
        public void haptic() {
            MAIN.post(() -> { if (owner != null) owner.performHapticFeedback(android.view.HapticFeedbackConstants.KEYBOARD_TAP); });
        }

        /** 1.3.1 第十一轮：锁屏当前是否也是本应用的动态壁纸（设置面板锁屏区块状态行用）。 */
        @JavascriptInterface
        public boolean isLockWallpaperActive() { return isOurLockWallpaper(context); }

        /** What the live wallpaper last reported (running, or why it shows the still painting). */
        @JavascriptInterface
        public String wallpaperStatus() { return context.getSharedPreferences("pond", Context.MODE_PRIVATE).getString("wallpaperStatus", ""); }

        @JavascriptInterface
        public void setWallpaper() { MAIN.post(() -> openWallpaperPicker(context)); }

        /** B：按预设 day/night 设置锁屏静态图（后台线程解码，避免阻塞 JS 桥线程）。 */
        @JavascriptInterface
        public void setLockWallpaper(final String preset) {
            new Thread(() -> {
                LockWallpaper.Result r;
                try {
                    r = LockWallpaper.applyPreset(context, preset);
                } catch (Throwable t) {
                    r = LockWallpaper.Result.failure(LockWallpaper.friendly(t));
                }
                notifyLockResult(owner, r);
            }).start();
        }

        /** B：从相册选一张图设为锁屏（ACTION_PICK content URI，不申请读媒体权限）。 */
        @JavascriptInterface
        public void pickLockWallpaper() {
            MAIN.post(() -> { if (MainActivity.current != null) MainActivity.current.launchLockPicker(); });
        }

        /** C：请求录制 10 秒循环视频，fps 由网页按品质给（high=60/eco=30）；授权+服务就绪后先回 __pondLoopArmed，结果经 window.__pondLoopResult 回传。 */
        @JavascriptInterface
        public void exportLoopVideo(final int fps) {
            MAIN.post(() -> { if (MainActivity.current != null) MainActivity.current.launchLoopExport(fps); });
        }

        /** C：网页顶部胶囊 3 秒淡出后调用，服务这才真正 start MediaRecorder（保证胶囊不进视频）。 */
        @JavascriptInterface
        public void beginLoopRecording() {
            MAIN.post(() -> { if (MainActivity.current != null) MainActivity.current.beginLoopRecording(); });
        }

        /** C 引导层：打开刚导出的视频（ACTION_VIEW）。 */
        @JavascriptInterface
        public void openLoopVideo(final String uri) {
            MAIN.post(() -> {
                if (uri == null || uri.isEmpty()) {
                    Toast.makeText(context, "视频尚未生成", Toast.LENGTH_SHORT).show();
                    return;
                }
                try {
                    Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(uri));
                    i.setDataAndType(Uri.parse(uri), "video/mp4");
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    context.startActivity(i);
                } catch (Exception e) {
                    Toast.makeText(context, "未找到可打开视频的应用", Toast.LENGTH_LONG).show();
                }
            });
        }

        /**
         * C 引导层：去系统壁纸设置。
         * BUG-4：vivo 上 ACTION_SET_WALLPAPER 会落到 com.vivo.gallery 的选图器（没用），
         * 而 ACTION_LIVE_WALLPAPER_CHOOSER 落到系统「壁纸」页（com.bbk.lite.theme WallpaperListActivity，含动态壁纸）。
         * 故回退顺序改为 ① 动态壁纸选择器 → ② ACTION_SET_WALLPAPER → ③ 系统设置首页。
         */
        @JavascriptInterface
        public void openLockWallpaperSettings() {
            MAIN.post(() -> openSystemWallpaperPage(context));
        }

        /** 1.3.1 第十轮：互动壁纸卡「关闭互动壁纸」——同一套已验过的回退顺序落到系统壁纸页，由用户换回系统自带壁纸。 */
        @JavascriptInterface
        public void openWallpaperSettings() {
            MAIN.post(() -> openSystemWallpaperPage(context));
        }
    }

    /**
     * 打开系统壁纸页（vivo 落 com.bbk.lite.theme WallpaperListActivity，含行为/静态/动态壁纸入口）。
     * 回退顺序沿用真机验证过的：① ACTION_LIVE_WALLPAPER_CHOOSER → ② ACTION_SET_WALLPAPER → ③ 系统设置首页。
     */
    static void openSystemWallpaperPage(Context context) {
        try {
            context.startActivity(new Intent(WallpaperManager.ACTION_LIVE_WALLPAPER_CHOOSER)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            return;
        } catch (Exception ignored) { }
        try {
            context.startActivity(new Intent(Intent.ACTION_SET_WALLPAPER)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            return;
        } catch (Exception ignored) { }
        try {
            context.startActivity(new Intent(android.provider.Settings.ACTION_HOME_SETTINGS)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            return;
        } catch (Exception ignored) { }
        Toast.makeText(context, "请在 系统设置 → 桌面、锁屏与壁纸 → 壁纸 中选择系统自带壁纸", Toast.LENGTH_LONG).show();
    }
}
