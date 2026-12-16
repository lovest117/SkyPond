// 半亩方塘 · 锁屏静态壁纸 / 10 秒循环视频的纯逻辑（不依赖 Android Framework，可在 JVM 上单测）。
// 与 app.js 里的 lockCrop / lockPresetAsset / loopFileName / loopFps / LOOP_SECONDS 保持同构，改动需两边同步。
package com.skypond.koipond;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

final class LockLogic {
    /** 循环视频固定录制 10 秒（首尾不保证无缝，文案禁止写“完美循环”）。 */
    static final int LOOP_SECONDS = 10;

    private LockLogic() { }

    static int evenInt(int n) {
        n = Math.round(n);
        return (n & 1) == 1 ? n + 1 : n;
    }

    /**
     * 居中裁剪：源裁剪矩形宽高比对齐目标（cover）、居中，结果宽高偶数化（H264 要求偶数尺寸）。
     * 返回 [sx, sy, sw, sh, outW, outH]：前四项是源图裁剪框，后两项是目标输出尺寸（均偶数）。
     */
    static int[] cropRect(int srcW, int srcH, int dstW, int dstH) {
        srcW = Math.max(1, srcW);
        srcH = Math.max(1, srcH);
        dstW = Math.max(2, dstW);
        dstH = Math.max(2, dstH);
        double target = (double) dstW / dstH;
        double sw, sh;
        if ((double) srcW / srcH > target) { sh = srcH; sw = sh * target; }
        else { sw = srcW; sh = sw / target; }
        int iw = evenInt((int) Math.round(sw));
        int ih = evenInt((int) Math.round(sh));
        if (iw > srcW) { iw = evenInt(srcW); ih = evenInt((int) Math.round(iw / target)); }
        if (ih > srcH) { ih = evenInt(srcH); iw = evenInt((int) Math.round(ih * target)); }
        iw = Math.min(iw, srcW);
        ih = Math.min(ih, srcH);
        int sx = (srcW - iw) / 2;
        int sy = (srcH - ih) / 2;
        return new int[] { sx, sy, iw, ih, evenInt(dstW), evenInt(dstH) };
    }

    /** day/night → assets/lockscreen 文件名；屏幕物理长边 >2400 用 1264 档，否则 1080 档。 */
    static String presetAsset(String preset, int longEdgePx) {
        String base = "night".equals(preset) ? "night" : "day";
        return longEdgePx > 2400 ? base + "@1264.webp" : base + ".webp";
    }

    /** 视频文件名 skypond-loop-yyyyMMdd-HHmmss.mp4（本地时区，秒位两位）。 */
    static String loopFileName(long epochMs) {
        return "skypond-loop-" + new SimpleDateFormat("yyyyMMdd-HHmmss", Locale.US).format(new Date(epochMs)) + ".mp4";
    }

    /** 录制帧率跟随画面品质：high=60，其余（含 eco）=30。 */
    static int loopFps(String quality) {
        return "high".equals(quality) ? 60 : 30;
    }


    /**
     * 假成功判定（实测 vivo V2309A / Android 15：主题动态壁纸接管锁屏时，第三方 setBitmap(FLAG_LOCK)
     * 不弹框、不抛异常，但锁屏 wallpaperId 前后不变）：必须走「存相册 → 系统壁纸页」的替代路径。
     */
    static boolean lockNeedsManualFallback(boolean liveBefore, int lockIdBefore, int lockIdAfter) {
        if (liveBefore) return true;            // 动态壁纸占用：直接兜底，不再先调 setBitmap
        return lockIdAfter == lockIdBefore;     // 设后 id 未变：假成功，不能报「已设置」
    }

    /** 兜底相册文件名：skypond-lockscreen-<kind>-<毫秒时间戳>.png（kind：day/night/pick，其它回落 day）。 */
    static String lockImageFileName(String kind, long epochMs) {
        String k = "night".equals(kind) ? "night" : ("pick".equals(kind) ? "pick" : "day");
        return "skypond-lockscreen-" + k + "-" + epochMs + ".png";
    }

    /**
     * BUG-1：判定「首次设锁屏是否连带改动了桌面壁纸」。
     * vivo 等机型在此前没有独立锁屏壁纸时，第一次 FLAG_LOCK 会同时写系统+锁屏（mWhich=3），
     * 把桌面动态壁纸顶成静态 ImageWallpaper。两个信号任一命中即判定连带：
     * ① 系统壁纸 id 发生变化；② 原本是动态壁纸（info 非空），设后变成静态（info 为空）。
     * 与 app.js 的 systemWallpaperAffected 保持同构，改动需两边同步。
     */
    static boolean systemWallpaperAffected(int sysIdBefore, int sysIdAfter, boolean liveBefore, boolean liveAfter) {
        if (sysIdBefore != sysIdAfter) return true;
        return liveBefore && !liveAfter;
    }

    /** 连带后的还原动作：0=无需处理；1=原静态壁纸，可用快照 setBitmap(FLAG_SYSTEM) 自动还原；2=原动态壁纸，无法程序化还原，需引导手动点「恢复桌面动态壁纸」。 */
    static int restoreAction(boolean affected, boolean liveBefore) {
        if (!affected) return 0;
        return liveBefore ? 2 : 1;
    }
}
