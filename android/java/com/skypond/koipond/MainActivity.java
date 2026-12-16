// 半亩方塘 · the pond with all its controls, full screen: feeding, naming koi, weather, sound, settings.
// It is the live wallpaper's settings screen too (see PondWallpaperService); on first launch it offers the
// system's live-wallpaper preview, so the pond goes straight onto the home screen. Changes made here reach the
// wallpaper as they are saved.
package com.skypond.koipond;

import android.app.Activity;
import android.app.WallpaperManager;
import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Rect;
import android.media.projection.MediaProjectionManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.view.DisplayCutout;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

public class MainActivity extends Activity {
    private static final int POND = PondWeb.POND;
    // PondWeb.Host 经此静态实例把相册选择 / 录屏授权等必须由 Activity 发起的流程转回来。
    static volatile MainActivity current;
    private static final int REQ_LOCK_PICK = 1001;
    private static final int REQ_PROJECTION = 1002;
    private static final int REQ_PERM = 1003;
    private static final String LOOP_TAG = "SkyPondLoop";
    private int pendingFps = 30;
    private FrameLayout root;
    private WebView web;
    private int[] insets = new int[4]; // cutout insets in CSS px: top, right, bottom, left
    // 真实挖孔矩形（屏幕物理像素坐标），API29+ 由 DisplayCutout.getBoundingRects() 提供；空列表表示取不到（网页 count=0，时间卡顶部回退为固定 2px、不叠 safe-top）。
    private List<Rect> cutoutRects = new ArrayList<>();
    private int winOffsetX, winOffsetY; // 窗口在屏幕中的左上角物理像素（全屏沉浸通常为 0），用于把挖孔坐标换算成视口坐标

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        current = this;
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(POND));
        // Let the pond run under a notch or punch-hole camera; the page keeps its controls clear of it.
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }
        root = new FrameLayout(this);
        root.setBackgroundColor(POND);
        if (Build.VERSION.SDK_INT >= 28) {
            root.setOnApplyWindowInsetsListener((v, in) -> {
                DisplayCutout cut = in.getDisplayCutout();
                float d = getResources().getDisplayMetrics().density;
                insets = cut == null ? new int[4] : new int[] {
                        Math.round(cut.getSafeInsetTop() / d), Math.round(cut.getSafeInsetRight() / d),
                        Math.round(cut.getSafeInsetBottom() / d), Math.round(cut.getSafeInsetLeft() / d) };
                // 曲面屏瀑布流 inset（API30+）：叠加到对应安全边距，避免卡片贴到弯曲边缘；没有则跳过。
                if (Build.VERSION.SDK_INT >= 30 && cut != null) {
                    android.graphics.Insets wf = cut.getWaterfallInsets();
                    if (wf != null) {
                        insets[0] += Math.round(wf.top / d);
                        insets[1] += Math.round(wf.right / d);
                        insets[2] += Math.round(wf.bottom / d);
                        insets[3] += Math.round(wf.left / d);
                    }
                }
                // 真实挖孔位置与尺寸（API29+）：网页据此精确避让，而不是只靠最大安全边距。API28 只有 safeInset，退化为空列表。
                if (Build.VERSION.SDK_INT >= 29 && cut != null) {
                    List<Rect> rs = cut.getBoundingRects();
                    cutoutRects = rs == null ? new ArrayList<>() : new ArrayList<>(rs);
                } else {
                    cutoutRects = new ArrayList<>();
                }
                int[] loc = new int[2];
                root.getLocationOnScreen(loc);
                winOffsetX = loc[0];
                winOffsetY = loc[1];
                pushInsets();
                return in;
            });
        }
        setContentView(root);
        createWebView();
        // 录制服务结果回页面（主线程 evaluateJavascript + toast）。
        LoopRecordService.listener = new LoopRecordService.Listener() {
            @Override
            public void onLoopArmed() {
                runOnUiThread(() -> {
                    enterRecordingImmersive();
                    if (web != null) web.evaluateJavascript("window.__pondLoopArmed&&window.__pondLoopArmed()", null);
                });
            }

            @Override
            public void onLoopResult(boolean ok, String uri, String fileName, String error) {
                runOnUiThread(() -> {
                    exitRecordingImmersive();
                    if (web != null) {
                        String js = "window.__pondLoopResult&&window.__pondLoopResult({ok:" + (ok ? "true" : "false")
                                + ",uri:" + JSONObject.quote(uri == null ? "" : uri)
                                + ",fileName:" + JSONObject.quote(fileName == null ? "" : fileName)
                                + ",error:" + JSONObject.quote(error == null ? "" : error) + "})";
                        web.evaluateJavascript(js, null);
                    }
                    if (!ok) Toast.makeText(MainActivity.this, error == null ? "录制失败" : error, Toast.LENGTH_LONG).show();
                });
            }
        };
        // First launch: go straight to the system preview that sets the pond as the live wallpaper.
        android.content.SharedPreferences prefs = getSharedPreferences("pond", MODE_PRIVATE);
        if (savedInstanceState == null && !prefs.getBoolean("offeredWallpaper", false) && !PondWeb.isOurWallpaper(this)) {
            prefs.edit().putBoolean("offeredWallpaper", true).apply();
            PondWeb.openWallpaperPicker(this);
        }
    }

    private void createWebView() {
        web = PondWeb.create(this, null, new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) { pushInsets(); }

            // Links in the page (the weather service credit) open in the phone's browser, not over the pond.
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (request.getUrl().toString().startsWith("file:")) return false;
                try { startActivity(new android.content.Intent(android.content.Intent.ACTION_VIEW, request.getUrl())); } catch (Exception ignored) { }
                return true;
            }

            // If the system reclaims the WebView's renderer (low memory, GPU reset), build a fresh one instead of crashing.
            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                root.removeView(view);
                PondWeb.destroy(view);
                createWebView();
                return true;
            }
        });
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    }

    // Hand the cutout insets to the page as CSS variables (WebView does not always report env(safe-area-inset-*)).
    private void pushInsets() {
        if (web == null) return;
        // Insets can arrive before the page exists; onPageFinished pushes them again.
        web.evaluateJavascript("(function(e){if(!e)return;var s=e.style;s.setProperty('--safe-top','" + insets[0] + "px');s.setProperty('--safe-right','" + insets[1]
                + "px');s.setProperty('--safe-bottom','" + insets[2] + "px');s.setProperty('--safe-left','" + insets[3]
                + "px');})(document.documentElement)", null);
        // 真实挖孔矩形（--cutout-count / --cutout-i-x/y/w/h）；取不到时助手注入 count=0，网页时间卡顶部回退固定 2px（不叠 safe-top；--safe-top 仍供页面控件避让）。
        web.evaluateJavascript(PondWeb.buildCutoutJs(cutoutRects, getResources().getDisplayMetrics().density, winOffsetX, winOffsetY), null);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            hideSystemUi();
            // 从系统壁纸页/预览页回来（焦点恢复）也刷新「互动壁纸」卡；页面侧还会延迟复核几次，兜住异步切换的竞态。
            if (web != null) web.evaluateJavascript("window.__pondWallpaperRefresh&&__pondWallpaperRefresh()", null);
        }
    }

    @SuppressWarnings("deprecation")
    private void hideSystemUi() {
        View decor = getWindow().getDecorView();
        decor.setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_FULLSCREEN);
    }

    // Out of sight the pond stops drawing and its sounds fall silent; it picks up where it was on return.
    @Override
    protected void onPause() {
        super.onPause();
        if (web != null) {
            web.evaluateJavascript("window.pondControl&&pondControl.pause(true);typeof persist==='function'&&persist()", null);
            web.onPause();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) {
            web.onResume();
            web.evaluateJavascript("window.pondControl&&pondControl.pause(false)", null);
            // 从系统壁纸页/预览页回来：就地刷新设置面板「互动壁纸」卡的状态行与主按钮文案（是否仍为半亩方塘动态壁纸）。
            web.evaluateJavascript("window.__pondWallpaperRefresh&&__pondWallpaperRefresh()", null);
        }
        hideSystemUi();
    }

    // Back closes an open panel or leaves immersive viewing first; only then does it send the pond to the background.
    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (web == null) { moveTaskToBack(true); return; }
        web.evaluateJavascript("(function(){var d=document.querySelector('dialog[open]');if(d){d.close();return 1;}"
                + "if(document.body.classList.contains('zen')&&typeof setZen==='function'){setZen(false);return 1;}return 0;})()",
                result -> { if (!"1".equals(result)) moveTaskToBack(true); });
    }

    // ===== B：相册选锁屏图（ACTION_PICK content URI，不申请读媒体权限）=====
    void launchLockPicker() {
        Intent pick = new Intent(Intent.ACTION_PICK, android.provider.MediaStore.Images.Media.EXTERNAL_CONTENT_URI);
        try {
            startActivityForResult(pick, REQ_LOCK_PICK);
        } catch (Exception e) {
            try {
                startActivityForResult(new Intent(Intent.ACTION_GET_CONTENT).setType("image/*"), REQ_LOCK_PICK);
            } catch (Exception e2) {
                Toast.makeText(this, "当前系统不支持选择图片", Toast.LENGTH_LONG).show();
            }
        }
    }

    // ===== B 兜底：vivo 等系统不接受第三方 FLAG_LOCK 时，把图片交给系统「设为壁纸」流程（用户选「锁屏」）=====
    void launchSystemWallpaperForUri(Uri uri) {
        try {
            Intent crop = WallpaperManager.getInstance(this).getCropAndSetWallpaperIntent(uri);
            crop.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(crop);
            Log.i("SkyPondLock", "fallback: launched getCropAndSetWallpaperIntent " + crop);
            return;
        } catch (Throwable t) {
            Log.i("SkyPondLock", "fallback: getCropAndSetWallpaperIntent failed: " + t);
        }
        try {
            Intent attach = new Intent(Intent.ACTION_ATTACH_DATA);
            attach.setDataAndType(uri, "image/*");
            attach.putExtra("mimeType", "image/*");
            attach.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Intent chooser = Intent.createChooser(attach, "设置壁纸");
            chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivity(chooser);
            Log.i("SkyPondLock", "fallback: launched ACTION_ATTACH_DATA chooser");
        } catch (Throwable t) {
            Log.i("SkyPondLock", "fallback: ACTION_ATTACH_DATA failed: " + t);
            Toast.makeText(this, "请在系统「设置 → 桌面、锁屏与壁纸 → 壁纸」里选择刚存到相册的图片", Toast.LENGTH_LONG).show();
        }
    }

    // ===== C：10 秒循环视频导出：先补齐运行时权限，再发起系统录屏授权 =====
    void launchLoopExport(int fps) {
        pendingFps = fps;
        List<String> need = new ArrayList<>();
        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            need.add(Manifest.permission.POST_NOTIFICATIONS); // 拒绝也允许继续，仅通知不可见
        }
        if (Build.VERSION.SDK_INT <= 28
                && checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
            need.add(Manifest.permission.WRITE_EXTERNAL_STORAGE); // API24-28 写公共 Movies/SkyPond 需要
        }
        Log.i(LOOP_TAG, "launchLoopExport fps=" + fps + " needPerm=" + need.size());
        if (!need.isEmpty()) requestPermissions(need.toArray(new String[0]), REQ_PERM);
        else launchProjection();
    }

    private void launchProjection() {
        try {
            MediaProjectionManager mpm = (MediaProjectionManager) getSystemService(MEDIA_PROJECTION_SERVICE);
            Intent capture;
            if (Build.VERSION.SDK_INT >= 34) {
                // Android 14+ 默认弹「单个应用 / 整个屏幕」的共享范围选择：实测 vivo V2309A（Android 15）
                // 在应用选择器选完自己后回到 onActivityResult 是 RESULT_CANCELED(0)/data=null，录制永远起不来。
                // 传 default-display 配置明确不要「单个应用」共享，回到整屏授权弹框（我们只录自己的池塘画面）。
                capture = mpm.createScreenCaptureIntent(android.media.projection.MediaProjectionConfig.createConfigForDefaultDisplay());
            } else {
                capture = mpm.createScreenCaptureIntent();
            }
            Log.i(LOOP_TAG, "launchProjection startActivityForResult(REQ_PROJECTION=" + REQ_PROJECTION + ", sdk=" + Build.VERSION.SDK_INT + ")");
            startActivityForResult(capture, REQ_PROJECTION);
        } catch (Exception e) {
            Log.i(LOOP_TAG, "launchProjection failed: " + e);
            Toast.makeText(this, "当前系统不支持录制，可改用系统自带录屏", Toast.LENGTH_LONG).show();
        }
    }

    /** C：网页胶囊 3 秒淡出后调用，通知已在运行的录制服务真正开始 MediaRecorder（第二阶段）。 */
    void beginLoopRecording() {
        try {
            Intent i = new Intent(this, LoopRecordService.class).setAction(LoopRecordService.ACTION_BEGIN);
            Log.i(LOOP_TAG, "beginLoopRecording startService(ACTION_BEGIN)");
            startService(i);
        } catch (Exception e) {
            Log.i(LOOP_TAG, "beginLoopRecording failed: " + e);
            if (web != null)
                web.evaluateJavascript("window.__pondLoopResult&&window.__pondLoopResult({ok:false,error:'当前系统不支持录制，可改用系统自带录屏'})", null);
        }
    }

    /** 录制期间真正隐藏状态栏/导航栏/手势条（API30+ 用 WindowInsetsController，低版本回退旧沉浸式 flag），保证 mp4 无系统栏残留。 */
    private void enterRecordingImmersive() {
        if (Build.VERSION.SDK_INT >= 30) {
            try {
                WindowInsetsController c = getWindow().getInsetsController();
                if (c != null) {
                    c.hide(WindowInsets.Type.systemBars());
                    c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                    return;
                }
            } catch (Throwable ignored) { }
        }
        hideSystemUi();
    }

    /** 录制结束/取消/失败后回到 App 常态沉浸（与 onWindowFocusChanged 的 hideSystemUi 一致），不把系统栏留在屏幕上。 */
    private void exitRecordingImmersive() {
        hideSystemUi();
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != REQ_PERM) return;
        Log.i(LOOP_TAG, "onRequestPermissionsResult REQ_PERM grants=" + (grantResults == null ? "null" : grantResults.length));
        // 旧系统写公共 Movies 必须有存储权限；通知权限被拒不阻断录制。
        if (Build.VERSION.SDK_INT <= 28
                && checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
            Toast.makeText(this, "需要存储权限才能保存视频", Toast.LENGTH_LONG).show();
            if (web != null)
                web.evaluateJavascript("window.__pondLoopResult&&window.__pondLoopResult({ok:false,error:'需要存储权限才能保存视频'})", null);
            return;
        }
        launchProjection();
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        Log.i(LOOP_TAG, "onActivityResult req=" + requestCode + " res=" + resultCode + " data=" + (data != null));
        if (requestCode == REQ_LOCK_PICK) {
            if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                final Uri uri = data.getData();
                new Thread(() -> {
                    LockWallpaper.Result r;
                    try {
                        r = LockWallpaper.applyUri(this, uri);
                    } catch (Throwable t) {
                        r = LockWallpaper.Result.failure(LockWallpaper.friendly(t));
                    }
                    PondWeb.notifyLockResult(web, r);
                }).start();
            }
            return;
        }
        if (requestCode == REQ_PROJECTION) {
            if (resultCode == RESULT_OK && data != null) {
                Intent svc = new Intent(this, LoopRecordService.class);
                svc.putExtra(LoopRecordService.EXTRA_RESULT_CODE, resultCode);
                svc.putExtra(LoopRecordService.EXTRA_RESULT_DATA, data);
                svc.putExtra(LoopRecordService.EXTRA_FPS, pendingFps);
                try {
                    if (Build.VERSION.SDK_INT >= 26) startForegroundService(svc);
                    else startService(svc);
                    Log.i(LOOP_TAG, "REQ_PROJECTION ok -> startForegroundService(LoopRecordService)");
                } catch (Throwable t) {
                    Log.i(LOOP_TAG, "REQ_PROJECTION start service failed: " + t);
                    exitRecordingImmersive();
                    if (web != null)
                        web.evaluateJavascript("window.__pondLoopResult&&window.__pondLoopResult({ok:false,error:'录制服务启动失败'})", null);
                }
            } else {
                // 用户在系统录屏授权框点了取消：恢复网页沉浸态并走统一失败回退（状态机还原）。
                Log.i(LOOP_TAG, "REQ_PROJECTION not ok: res=" + resultCode + " data=" + (data != null));
                exitRecordingImmersive();
                if (web != null)
                    web.evaluateJavascript("window.__pondLoopResult&&window.__pondLoopResult({ok:false,error:'已取消录制'})", null);
            }
        }
    }

    @Override
    protected void onDestroy() {
        LoopRecordService.listener = null;
        current = null;
        PondWeb.destroy(web);
        web = null;
        super.onDestroy();
    }
}
