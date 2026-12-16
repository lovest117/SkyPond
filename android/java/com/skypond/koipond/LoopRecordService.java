// 半亩方塘 · 10 秒循环视频导出（C 方案）。
// 前台服务（foregroundServiceType=mediaProjection）：先 startForeground（带 mediaProjection 类型）再 getMediaProjection
// （targetSdk=34 顺序反了会 SecurityException）；MediaRecorder 录 H264 无声 MP4 到 Movies/SkyPond，录满 10 秒自动停。
// 任何取消 / 异常都删除半截文件、停服务并经 listener 回页面 toast，绝不崩、绝不留半截文件。
package com.skypond.koipond;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Point;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.MediaRecorder;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.ParcelFileDescriptor;
import android.provider.MediaStore;
import android.util.Log;
import android.view.WindowManager;

import java.io.File;

public class LoopRecordService extends Service {
    static final String EXTRA_RESULT_CODE = "resultCode";
    static final String EXTRA_RESULT_DATA = "resultData";
    static final String EXTRA_FPS = "fps";
    /** 第二阶段动作：网页顶部胶囊 3 秒淡出后发来，此时才真正 start MediaRecorder。 */
    static final String ACTION_BEGIN = "com.skypond.koipond.loop.BEGIN";
    private static final String CHANNEL = "skypond_loop";
    private static final int NOTIF_ID = 20261215;
    private static final String TAG = "SkyPondLoop";

    /** 录制结果回传：ok=false 时 error 为可直接 toast 的中文文案。 */
    interface Listener {
        void onLoopResult(boolean ok, String uri, String fileName, String error);
        /** 第一阶段就绪：前台服务 + MediaProjection 已拿到，网页可展示 3 秒切换胶囊。 */
        void onLoopArmed();
    }

    static volatile Listener listener;

    private final Handler main = new Handler(Looper.getMainLooper());
    private MediaProjection projection;
    private VirtualDisplay virtualDisplay;
    private MediaRecorder recorder;
    private ParcelFileDescriptor pfd;
    private Uri mediaUri;
    private File legacyFile;
    private String fileName;
    private int fps = 30;
    private int resultCode;
    private Intent resultData;
    private boolean finished;
    private boolean armed;

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) {
            stopSelf();
            return START_NOT_STICKY;
        }
        Log.i(TAG, "onStartCommand action=" + intent.getAction());
        // 第二阶段：网页胶囊淡出后才开始录制（保证胶囊不进视频）。
        if (ACTION_BEGIN.equals(intent.getAction())) {
            main.post(this::beginRecording);
            return START_NOT_STICKY;
        }
        resultCode = intent.getIntExtra(EXTRA_RESULT_CODE, 0);
        resultData = intent.getParcelableExtra(EXTRA_RESULT_DATA);
        fps = intent.getIntExtra(EXTRA_FPS, 30);
        fileName = LockLogic.loopFileName(System.currentTimeMillis());
        try {
            startForegroundCompat("正在准备录制池塘", "半亩方塘 · 即将开始 10 秒循环视频");
            // 顺序关键：必须先 startForeground(mediaProjection 类型)，再 getMediaProjection。
            MediaProjectionManager mpm = (MediaProjectionManager) getSystemService(MEDIA_PROJECTION_SERVICE);
            projection = mpm.getMediaProjection(resultCode, resultData);
            if (projection == null) throw new IllegalStateException("MediaProjection 为空");
            projection.registerCallback(new MediaProjection.Callback() {
                @Override
                public void onStop() {
                    fail("录制被系统中断");
                }
            }, main);
            // 第一阶段只武装、不录：通知网页展示 3 秒胶囊，胶囊淡出后网页再发 ACTION_BEGIN。
            armed = true;
            if (listener != null) listener.onLoopArmed();
        } catch (Throwable t) {
            Log.e(TAG, "start failed", t);
            fail(friendly(t));
        }
        return START_NOT_STICKY;
    }

    /** 第二阶段：真正创建 MediaRecorder / VirtualDisplay 并开始 10 秒计时。 */
    private void beginRecording() {
        if (finished || recorder != null || !armed) return;
        try {
            updateNotification("正在录制池塘 10 秒", "半亩方塘 · 循环视频导出中");
            record();
            main.postDelayed(this::finishRecording, LockLogic.LOOP_SECONDS * 1000L);
        } catch (Throwable t) {
            Log.e(TAG, "begin failed", t);
            fail(friendly(t));
        }
    }

    private void updateNotification(String title, String text) {
        try {
            Notification n = new Notification.Builder(this, CHANNEL)
                    .setContentTitle(title)
                    .setContentText(text)
                    .setSmallIcon(android.R.drawable.ic_media_play)
                    .setOngoing(true)
                    .build();
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            nm.notify(NOTIF_ID, n);
        } catch (Throwable ignored) { }
    }

    private void startForegroundCompat(String title, String text) {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "池塘循环视频录制", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("正在录制池塘 10 秒循环视频");
            nm.createNotificationChannel(ch);
        }
        Notification n = new Notification.Builder(this, CHANNEL)
                .setContentTitle(title)
                .setContentText(text)
                .setSmallIcon(android.R.drawable.ic_media_play)
                .setOngoing(true)
                .build();
        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(NOTIF_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);
        } else {
            startForeground(NOTIF_ID, n);
        }
    }

    private Point screenSize() {
        WindowManager wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        Point p = new Point();
        if (Build.VERSION.SDK_INT >= 17) wm.getDefaultDisplay().getRealSize(p);
        else wm.getDefaultDisplay().getSize(p);
        return p;
    }

    @SuppressWarnings("deprecation")
    private void record() throws Exception {
        Point sz = screenSize();
        int w = LockLogic.evenInt(sz.x);
        int h = LockLogic.evenInt(sz.y);
        int bitrate = Math.max(2_000_000, w * h * 5);

        recorder = new MediaRecorder();
        recorder.setVideoSource(MediaRecorder.VideoSource.SURFACE);
        recorder.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
        recorder.setVideoEncoder(MediaRecorder.VideoEncoder.H264);
        recorder.setVideoSize(w, h);
        recorder.setVideoFrameRate(fps);
        recorder.setVideoEncodingBitRate(bitrate);
        recorder.setOrientationHint(0);
        // 不设置音频源：无声视频。

        if (Build.VERSION.SDK_INT >= 29) {
            ContentValues v = new ContentValues();
            v.put(MediaStore.Video.Media.DISPLAY_NAME, fileName);
            v.put(MediaStore.Video.Media.MIME_TYPE, "video/mp4");
            v.put(MediaStore.Video.Media.RELATIVE_PATH, "Movies/SkyPond");
            v.put(MediaStore.Video.Media.IS_PENDING, 1);
            mediaUri = getContentResolver().insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, v);
            if (mediaUri == null) throw new IllegalStateException("无法创建 MediaStore 条目");
            pfd = getContentResolver().openFileDescriptor(mediaUri, "rw");
            if (pfd == null) throw new IllegalStateException("无法打开输出文件");
            recorder.setOutputFile(pfd.getFileDescriptor());
        } else {
            File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MOVIES), "SkyPond");
            if (!dir.exists() && !dir.mkdirs()) throw new IllegalStateException("无法创建 Movies/SkyPond");
            legacyFile = new File(dir, fileName);
            recorder.setOutputFile(legacyFile.getAbsolutePath());
        }

        recorder.prepare();
        int dpi = getResources().getDisplayMetrics().densityDpi;
        virtualDisplay = projection.createVirtualDisplay("skypond-loop", w, h, dpi,
                DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, recorder.getSurface(), null, main);
        recorder.start();
        Log.i(TAG, "recording " + w + "x" + h + "@" + fps + " -> " + fileName);
    }

    private void finishRecording() {
        if (finished) return;
        finished = true;
        String uriStr = "";
        try {
            if (recorder != null) recorder.stop();
            if (Build.VERSION.SDK_INT >= 29) {
                ContentValues v = new ContentValues();
                v.put(MediaStore.Video.Media.IS_PENDING, 0);
                getContentResolver().update(mediaUri, v, null, null);
                uriStr = mediaUri.toString();
            } else if (legacyFile != null && legacyFile.exists()) {
                android.media.MediaScannerConnection.scanFile(this,
                        new String[] { legacyFile.getAbsolutePath() }, new String[] { "video/mp4" }, null);
                ContentValues v = new ContentValues();
                v.put(MediaStore.Video.Media.DATA, legacyFile.getAbsolutePath());
                v.put(MediaStore.Video.Media.MIME_TYPE, "video/mp4");
                mediaUri = getContentResolver().insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, v);
                uriStr = mediaUri != null ? mediaUri.toString() : Uri.fromFile(legacyFile).toString();
            }
            Log.i(TAG, "saved " + uriStr);
            if (listener != null) listener.onLoopResult(true, uriStr, fileName, null);
        } catch (Throwable t) {
            Log.e(TAG, "finish failed", t);
            deletePartial();
            if (listener != null) listener.onLoopResult(false, "", fileName, friendly(t));
        } finally {
            release();
            try { stopForeground(true); } catch (Exception ignored) { }
            stopSelf();
        }
    }

    private void fail(String msg) {
        if (finished) return;
        finished = true;
        deletePartial();
        if (listener != null) listener.onLoopResult(false, "", fileName, msg);
        release();
        try { stopForeground(true); } catch (Exception ignored) { }
        stopSelf();
    }

    private void deletePartial() {
        try { if (mediaUri != null && Build.VERSION.SDK_INT >= 29) getContentResolver().delete(mediaUri, null, null); }
        catch (Exception ignored) { }
        try { if (legacyFile != null) legacyFile.delete(); } catch (Exception ignored) { }
    }

    private void release() {
        try { if (virtualDisplay != null) virtualDisplay.release(); } catch (Exception ignored) { }
        try { if (recorder != null) { recorder.reset(); recorder.release(); } } catch (Exception ignored) { }
        try { if (pfd != null) pfd.close(); } catch (Exception ignored) { }
        try { if (projection != null) projection.stop(); } catch (Exception ignored) { }
        virtualDisplay = null;
        recorder = null;
        pfd = null;
        projection = null;
    }

    private String friendly(Throwable t) {
        if (t instanceof SecurityException) return "当前系统不允许录制屏幕，可改用系统自带录屏";
        if (t instanceof OutOfMemoryError) return "录制失败：内存不足，可降低画面品质后重试";
        return "当前系统不支持录制，可改用系统自带录屏";
    }
}
