// 半亩方塘 · 安卓锁屏静态壁纸设置（B 方案）。
// 预设图来自 APK assets/assets/lockscreen/（构建脚本白名单拷入），相册图来自 ACTION_PICK 的 content URI（不申请读媒体权限）。
// 解码先 inSampleSize 缩放、再按屏幕比例居中裁剪并缩放到物理屏尺寸，避免大图 OOM；最后 WallpaperManager FLAG_LOCK 只改锁屏。
package com.skypond.koipond;

import android.app.WallpaperManager;
import android.content.ContentValues;
import android.content.Context;
import android.content.res.AssetManager;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.content.res.Resources;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.net.Uri;
import android.util.DisplayMetrics;
import android.util.Log;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

final class LockWallpaper {
    private static final String TAG = "SkyPondLock";
    /** 实测 vivo（OriginOS / Android 15）：相册「设为锁屏」流程会把桌面一起改成静态（mSystemWasBoth=true），
     *  而走「手机动态壁纸 → 设为壁纸」在 vivo 预览页选范围「桌面」即可恢复动态且锁屏保持静态。 */
    private static final String HINT_DESKTOP_LIVE = "如果桌面被系统一并改成静态，请在「手机动态壁纸」里点「设为壁纸」并选「桌面」恢复池塘动态壁纸";
    private LockWallpaper() { }

    /** 设置结果：ok + 面向用户的 message + 桌面连带检测/还原状态（供网页把按钮改成「恢复桌面动态壁纸」）。 */
    static final class Result {
        boolean ok;
        String message;
        boolean desktopAffected;
        boolean restoredSystem;
        boolean needLiveRestore;
        /** 系统没接受 FLAG_LOCK（id 未变）时的兜底：图已写入相册，需转系统「设为壁纸」流程由用户选「锁屏」。 */
        boolean manual;
        String imageUri;

        static Result success(String msg) { Result r = new Result(); r.ok = true; r.message = msg; return r; }
        static Result failure(String msg) { Result r = new Result(); r.ok = false; r.message = msg; return r; }
    }

    /** 按预设（day/night）设置锁屏；屏幕长边 >2400 自动选 1264 档。 */
    static Result applyPreset(Context ctx, String preset) {
        try {
            DisplayMetrics dm = ctx.getResources().getDisplayMetrics();
            int w = dm.widthPixels, h = dm.heightPixels;
            String file = LockLogic.presetAsset(preset, Math.max(w, h));
            Bitmap bmp = decodeCrop(ctx, "assets/lockscreen/" + file, null, w, h);
            return setLockAndGuardDesktop(ctx, bmp, "night".equals(preset) ? "night" : "day");
        } catch (Throwable t) {
            return Result.failure(friendly(t));
        }
    }

    /** 把相册选中的 content URI 居中裁剪到屏幕比例后设为锁屏。 */
    static Result applyUri(Context ctx, Uri uri) {
        try {
            DisplayMetrics dm = ctx.getResources().getDisplayMetrics();
            Bitmap bmp = decodeCrop(ctx, null, uri, dm.widthPixels, dm.heightPixels);
            return setLockAndGuardDesktop(ctx, bmp, "pick");
        } catch (Throwable t) {
            return Result.failure(friendly(t));
        }
    }

    /**
     * 设锁屏并处理 BUG-1：部分机型（实测 vivo V2309A / Android15）在「此前无独立锁屏」时，
     * 第一次 FLAG_LOCK 会同时写系统+锁屏，把桌面动态壁纸顶成静态图。
     * 设前快照系统壁纸 id / 是否动态 / 静态位图；设后复查：
     *  - 原静态：用快照 setBitmap(FLAG_SYSTEM) 自动还原桌面，只留锁屏为新图；
     *  - 原动态：无法程序化还原，返回 needLiveRestore，由网页 toast + 把「设为壁纸」按钮改成「恢复桌面动态壁纸」。
     */
    private static Result setLockAndGuardDesktop(Context ctx, Bitmap lockBmp, String kind) {
        WallpaperManager wm = WallpaperManager.getInstance(ctx.getApplicationContext());
        boolean liveBefore = wm.getWallpaperInfo() != null;
        if (liveBefore) {
            // 实测 vivo（OriginOS / Android 15）：桌面+锁屏被 vivo 主题动态壁纸接管时，第三方 setBitmap(FLAG_LOCK)
            // 不弹确认框、不抛异常、锁屏 id 也不变（静默忽略）。直接走替代路径，不再白调。
            return manualFallback(ctx, lockBmp, kind, "live");
        }
        int lockIdBefore = safeWallpaperId(wm, WallpaperManager.FLAG_LOCK);
        int sysIdBefore = safeWallpaperId(wm, WallpaperManager.FLAG_SYSTEM);
        Bitmap snapshot = snapshotSystem(wm);
        int ret;
        try {
            // which=FLAG_LOCK（API24+，minSdk 正好 24）；allowBackup=true，visibleCropHint=null（已自行裁到屏幕比例）。
            ret = wm.setBitmap(lockBmp, null, true, WallpaperManager.FLAG_LOCK);
        } catch (IOException e) {
            Log.i(TAG, "setBitmap(FLAG_LOCK) IOException: " + e);
            recycle(snapshot);
            return Result.failure("设置失败：图片写入失败");
        }
        int lockIdAfter = safeWallpaperId(wm, WallpaperManager.FLAG_LOCK);
        int sysIdAfter = safeWallpaperId(wm, WallpaperManager.FLAG_SYSTEM);
        boolean liveAfter = wm.getWallpaperInfo() != null;
        Log.i(TAG, "setBitmap(FLAG_LOCK) ret=" + ret + " lockId " + lockIdBefore + "->" + lockIdAfter
                + " sysId " + sysIdBefore + "->" + sysIdAfter + " live " + liveBefore + "->" + liveAfter);
        if (LockLogic.lockNeedsManualFallback(liveBefore, lockIdBefore, lockIdAfter)) {
            // 设完锁屏 id 未变 = 假成功（不抛异常但没生效）：不能报「已设置」，转替代路径。
            recycle(snapshot);
            return manualFallback(ctx, lockBmp, kind, "not-applied");
        }
        boolean affected = LockLogic.systemWallpaperAffected(sysIdBefore, sysIdAfter, liveBefore, liveAfter);
        Result r = Result.success("锁屏壁纸已设置。" + HINT_DESKTOP_LIVE);
        if (affected) {
            r.desktopAffected = true;
            int action = LockLogic.restoreAction(true, liveBefore);
            if (action == 2) {
                // 原桌面是动态壁纸：位图快照无法还原动态效果，引导用户点按钮重新设池塘动态壁纸。
                r.needLiveRestore = true;
                r.message = "锁屏壁纸已设置；本机型首次设置会把桌面壁纸一起改，点「恢复桌面动态壁纸」可重新设为池塘动态壁纸";
            } else if (snapshot != null) {
                try {
                    wm.setBitmap(snapshot, null, true, WallpaperManager.FLAG_SYSTEM);
                    r.restoredSystem = true;
                    r.message = "锁屏壁纸已设置；检测到首次设置连带改动了桌面，已自动还原桌面壁纸";
                } catch (Throwable t) {
                    r.needLiveRestore = true;
                    r.message = "锁屏壁纸已设置；桌面壁纸未能自动还原，可点「设为壁纸」重新设置";
                }
            } else {
                r.needLiveRestore = true;
                r.message = "锁屏壁纸已设置；桌面壁纸被连带修改，可点「设为壁纸」重新设置桌面";
            }
        }
        recycle(snapshot);
        return r;
    }

    /**
     * 替代路径（vivo 主题/动态壁纸接管锁屏、或直接设置假成功时）：把已裁到屏幕比例的锁屏图写入相册
     * Pictures/SkyPond，由上层拉起系统「设为壁纸」流程（用户选「锁屏」）。返回 ok=false + manual=true，
     * 由网页 toast 真话文案、原生侧启动系统页面。
     */
    private static Result manualFallback(Context ctx, Bitmap lockBmp, String kind, String reason) {
        String fileName = LockLogic.lockImageFileName(kind, System.currentTimeMillis());
        String saved = saveToGallery(ctx, lockBmp, fileName);
        Log.i(TAG, "manual fallback (" + reason + "): saved=" + saved + " name=" + fileName);
        Result r = Result.failure(saved != null
                ? "已保存锁屏图到相册 Pictures/SkyPond，请在弹出的系统壁纸页里选它为「锁屏」。" + HINT_DESKTOP_LIVE
                : "这台手机不接受直接设置锁屏。请到 设置 → 桌面、锁屏与壁纸 → 壁纸 → 从相册 选锁屏图设为「锁屏」。" + HINT_DESKTOP_LIVE);
        r.manual = true;
        r.imageUri = saved;
        return r;
    }

    private static int safeWallpaperId(WallpaperManager wm, int which) {
        try { return wm.getWallpaperId(which); } catch (Throwable t) { return 0; }
    }

    /** 快照当前系统静态壁纸为位图（android-34 公开 SDK 无 getBitmap(int)，统一走 getDrawable 绘制）；动态壁纸不调用。 */
    private static Bitmap snapshotSystem(WallpaperManager wm) {
        try {
            Drawable d = wm.getDrawable(WallpaperManager.FLAG_SYSTEM);
            if (d == null) d = wm.getDrawable();
            if (d == null) return null;
            int w = d.getIntrinsicWidth();
            int h = d.getIntrinsicHeight();
            if (w <= 0 || h <= 0) {
                DisplayMetrics dm = Resources.getSystem().getDisplayMetrics();
                w = dm.widthPixels;
                h = dm.heightPixels;
            }
            if (w <= 0 || h <= 0) return null;
            Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
            Canvas c = new Canvas(b);
            d.setBounds(0, 0, w, h);
            d.draw(c);
            return b;
        } catch (Throwable t) {
            return null;
        }
    }

    /** 把裁好的锁屏图写入公共相册 Pictures/SkyPond（MediaStore；API29+ 用 IS_PENDING + RELATIVE_PATH，不申请存储权限）。 */
    private static String saveToGallery(Context ctx, Bitmap bmp, String fileName) {
        if (bmp == null || fileName == null) return null;
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                ContentValues v = new ContentValues();
                v.put(MediaStore.Images.Media.DISPLAY_NAME, fileName);
                v.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
                v.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/SkyPond");
                v.put(MediaStore.Images.Media.IS_PENDING, 1);
                Uri uri = ctx.getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
                if (uri == null) return null;
                OutputStream os = ctx.getContentResolver().openOutputStream(uri);
                if (os == null) return null;
                try { bmp.compress(Bitmap.CompressFormat.PNG, 100, os); } finally { os.close(); }
                ContentValues done = new ContentValues();
                done.put(MediaStore.Images.Media.IS_PENDING, 0);
                ctx.getContentResolver().update(uri, done, null, null);
                return uri.toString();
            }
            File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES), "SkyPond");
            if (!dir.exists() && !dir.mkdirs()) return null;
            File f = new File(dir, fileName);
            FileOutputStream fo = new FileOutputStream(f);
            try { bmp.compress(Bitmap.CompressFormat.PNG, 100, fo); } finally { fo.close(); }
            android.media.MediaScannerConnection.scanFile(ctx, new String[] { f.getAbsolutePath() }, new String[] { "image/png" }, null);
            return Uri.fromFile(f).toString();
        } catch (Throwable t) {
            Log.i(TAG, "saveToGallery failed: " + t);
            return null;
        }
    }

    private static void recycle(Bitmap b) {
        if (b != null) try { b.recycle(); } catch (Throwable ignored) { }
    }

    /** 先读边界算 inSampleSize，再解码、居中裁剪、缩放到目标屏尺寸；调用方负责在后台线程执行。 */
    private static Bitmap decodeCrop(Context ctx, String assetPath, Uri uri, int screenW, int screenH) throws IOException {
        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        InputStream in = open(ctx, assetPath, uri);
        try {
            BitmapFactory.decodeStream(in, null, bounds);
        } finally {
            close(in);
        }
        int srcW = bounds.outWidth, srcH = bounds.outHeight;
        if (srcW <= 0 || srcH <= 0) throw new IOException("无法读取图片尺寸");

        int sample = 1;
        while ((srcW / sample) >= screenW * 2 && (srcH / sample) >= screenH * 2) sample *= 2;

        BitmapFactory.Options opt = new BitmapFactory.Options();
        opt.inSampleSize = sample;
        opt.inPreferredConfig = Bitmap.Config.ARGB_8888;
        InputStream in2 = open(ctx, assetPath, uri);
        Bitmap raw;
        try {
            raw = BitmapFactory.decodeStream(in2, null, opt);
        } finally {
            close(in2);
        }
        if (raw == null) throw new IOException("图片解码失败");

        int[] c = LockLogic.cropRect(raw.getWidth(), raw.getHeight(), screenW, screenH);
        Bitmap cropped = raw;
        if (c[0] != 0 || c[1] != 0 || c[2] != raw.getWidth() || c[3] != raw.getHeight()) {
            cropped = Bitmap.createBitmap(raw, c[0], c[1], c[2], c[3]);
            if (cropped != raw) raw.recycle();
        }
        Bitmap out = Bitmap.createScaledBitmap(cropped, c[4], c[5], true);
        if (out != cropped) cropped.recycle();
        return out;
    }

    private static InputStream open(Context ctx, String assetPath, Uri uri) throws IOException {
        if (assetPath != null) {
            AssetManager am = ctx.getAssets();
            return am.open(assetPath);
        }
        return ctx.getContentResolver().openInputStream(uri);
    }

    private static void close(InputStream in) {
        if (in != null) try { in.close(); } catch (IOException ignored) { }
    }

    /** 把各类异常翻译成明确的中文 toast 文案，绝不静默、绝不崩。 */
    static String friendly(Throwable t) {
        if (t instanceof SecurityException) return "当前系统不允许第三方设置锁屏壁纸";
        if (t instanceof UnsupportedOperationException) return "当前系统不支持设置锁屏壁纸";
        if (t instanceof OutOfMemoryError) return "设置失败：图片过大，请换一张更小的图";
        if (t instanceof IOException) return "设置失败：图片读取或写入失败";
        return "设置失败：" + (t.getMessage() == null ? "未知错误" : t.getMessage());
    }
}
