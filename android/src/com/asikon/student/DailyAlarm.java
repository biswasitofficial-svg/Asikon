package com.asikon.student;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Person;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import java.time.LocalTime;
import java.time.ZonedDateTime;

public final class DailyAlarm extends BroadcastReceiver {
    private static final String FIRE = "com.asikon.student.DAILY_CHECK_IN";
    private static final String DECLINE = "com.asikon.student.DECLINE";
    private static final String CHANNEL = "daily-check-ins";
    private static final int NOTIFICATION = 70;

    static SharedPreferences preferences(Context context) {
        return context.getSharedPreferences("asikon", Context.MODE_PRIVATE);
    }

    static boolean exactAvailable(Context context) {
        return Build.VERSION.SDK_INT < 31 || context.getSystemService(AlarmManager.class).canScheduleExactAlarms();
    }

    static boolean schedule(Context context) {
        String time = preferences(context).getString("time", "");
        if (time.isEmpty()) return false;
        LocalTime selected = LocalTime.parse(time);
        ZonedDateTime now = ZonedDateTime.now(java.time.ZoneId.of(preferences(context).getString("timezone", "UTC")));
        ZonedDateTime next = now.toLocalDate().atTime(selected).atZone(now.getZone());
        if (!next.isAfter(now)) next = now.toLocalDate().plusDays(1).atTime(selected).atZone(now.getZone());
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        long millis = next.toInstant().toEpochMilli();
        PendingIntent launch = pending(context, FIRE, 1);
        if (exactAvailable(context)) {
            try {
                alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, millis, launch);
                return true;
            } catch (SecurityException ignored) {
                // A settings change can revoke exact permission between checking and scheduling.
            }
        }
        alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, millis, launch);
        return false;
    }

    private static PendingIntent pending(Context context, String action, int request) {
        Intent intent = new Intent(context, DailyAlarm.class).setAction(action);
        return PendingIntent.getBroadcast(context, request, intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static boolean testReminder(Context context) {
        if (!context.getSystemService(NotificationManager.class).areNotificationsEnabled()) return false;
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        long due = System.currentTimeMillis() + 120000;
        PendingIntent test = pending(context, FIRE + ".TEST", 4);
        try {
            if (exactAvailable(context)) alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, due, test);
            else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, due, test);
        } catch (SecurityException e) {
            alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, due, test);
        }
        return true;
    }

    static void pause(Context context) {
        context.getSystemService(AlarmManager.class).cancel(pending(context, FIRE + ".TEST", 4));
        preferences(context).edit().remove("time").apply();
        context.getSystemService(AlarmManager.class).cancel(pending(context, FIRE, 1));
        context.getSystemService(NotificationManager.class).cancel(NOTIFICATION);
    }

    static void clearIncoming(Context context) {
        context.getSystemService(NotificationManager.class).cancel(NOTIFICATION);
    }

    @Override public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (DECLINE.equals(action)) { clearIncoming(context); return; }
        if (!(FIRE + ".TEST").equals(action)) {
            if (preferences(context).getString("time", "").isEmpty()) return;
            schedule(context);
            if (!FIRE.equals(action)) return;
        }
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (!manager.areNotificationsEnabled()) return;
        manager.createNotificationChannel(new NotificationChannel(CHANNEL, "Daily study check-in",
                NotificationManager.IMPORTANCE_HIGH));
        Intent open = new Intent(context, MainActivity.class).putExtra("incoming", true)
                .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent accepted = PendingIntent.getActivity(context, 3, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder notice = new Notification.Builder(context, CHANNEL)
                .setSmallIcon(android.R.drawable.ic_btn_speak_now)
                .setContentTitle("Asikon study check-in")
                .setContentText("Your scheduled study session is ready")
                .setCategory(Notification.CATEGORY_CALL)
                .setVisibility(Notification.VISIBILITY_PRIVATE)
                .setContentIntent(accepted)
                .setAutoCancel(true).setTimeoutAfter(120_000);
        if (Build.VERSION.SDK_INT >= 31) {
            Person tutor = new Person.Builder().setName("Asikon study check-in").setImportant(true).build();
            notice.setStyle(Notification.CallStyle.forIncomingCall(tutor, pending(context, DECLINE, 2), accepted));
        } else {
            notice.addAction(new Notification.Action.Builder(null, "Decline", pending(context, DECLINE, 2)).build());
            notice.addAction(new Notification.Action.Builder(null, "Answer", accepted).build());
        }
        manager.notify(NOTIFICATION, notice.build());
    }
}
