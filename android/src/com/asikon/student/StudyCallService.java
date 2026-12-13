package com.asikon.student;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Person;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;

public final class StudyCallService extends Service {
    static final String ACTION_START = "com.asikon.student.STUDY_CALL_START";
    static final String ACTION_STOP = "com.asikon.student.STUDY_CALL_STOP";
    static final String ACTION_END_FROM_NOTIFICATION = "com.asikon.student.STUDY_CALL_END_FROM_NOTIFICATION";
    static final String ACTION_END_CALL = "com.asikon.student.STUDY_CALL_END";
    private static final String CHANNEL = "active-study-call";
    private static final int NOTIFICATION_ID = 71;
    private static final long MAX_CALL_MS = 15 * 60 * 1000L;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private PowerManager.WakeLock wakeLock;
    private final Runnable hardStop = () -> {
        sendBroadcast(new Intent(ACTION_END_CALL).setPackage(getPackageName()));
        stopSelf();
    };

    @Override public void onCreate() {
        super.onCreate();
        NotificationChannel channel = new NotificationChannel(
                CHANNEL, "Active Asikon study call", NotificationManager.IMPORTANCE_LOW
        );
        channel.setDescription("Keeps the active 15-minute study call available while the phone is locked.");
        getSystemService(NotificationManager.class).createNotificationChannel(channel);
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? ACTION_START : intent.getAction();
        if (ACTION_END_FROM_NOTIFICATION.equals(action)) {
            sendBroadcast(new Intent(ACTION_END_CALL).setPackage(getPackageName()));
            stopSelf();
            return START_NOT_STICKY;
        }
        if (ACTION_STOP.equals(action)) {
            stopSelf();
            return START_NOT_STICKY;
        }
        Notification notification = buildNotification();
        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE);
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
        acquireWakeLock();
        handler.removeCallbacks(hardStop);
        handler.postDelayed(hardStop, MAX_CALL_MS);
        return START_NOT_STICKY;
    }

    private Notification buildNotification() {
        Intent open = new Intent(this, MainActivity.class)
                .putExtra("resumeStudyCall", true)
                .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent content = PendingIntent.getActivity(this, 701, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Intent stop = new Intent(this, StudyCallService.class).setAction(ACTION_END_FROM_NOTIFICATION);
        PendingIntent stopPending = PendingIntent.getService(this, 702, stop,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Person tutor = new Person.Builder().setName("Asikon AI tutor").setImportant(true).build();
        Notification.Builder builder = new Notification.Builder(this, CHANNEL)
                .setSmallIcon(android.R.drawable.ic_btn_speak_now)
                .setContentTitle("Asikon study call")
                .setContentText("Your 15-minute session is in progress")
                .setCategory(Notification.CATEGORY_CALL)
                .setVisibility(Notification.VISIBILITY_PRIVATE)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setContentIntent(content)
                .addAction(new Notification.Action.Builder(null, "End call", stopPending).build());
        if (Build.VERSION.SDK_INT >= 31) builder.setStyle(Notification.CallStyle.forOngoingCall(tutor, stopPending));
        return builder.build();
    }

    private void acquireWakeLock() {
        if (wakeLock != null && wakeLock.isHeld()) return;
        PowerManager power = getSystemService(PowerManager.class);
        wakeLock = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Asikon:StudyCall");
        wakeLock.setReferenceCounted(false);
        wakeLock.acquire(MAX_CALL_MS + 30000L);
    }

    private void releaseWakeLock() {
        if (wakeLock != null && wakeLock.isHeld()) {
            try { wakeLock.release(); } catch (RuntimeException ignored) {}
        }
        wakeLock = null;
    }

    @Override public void onDestroy() {
        handler.removeCallbacks(hardStop);
        releaseWakeLock();
        stopForeground(STOP_FOREGROUND_REMOVE);
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}
