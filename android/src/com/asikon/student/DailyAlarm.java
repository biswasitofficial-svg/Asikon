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

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.time.Instant;
import java.time.LocalTime;
import java.time.ZonedDateTime;
import java.util.UUID;

public final class DailyAlarm extends BroadcastReceiver {
    private static final String FIRE = "com.asikon.student.DAILY_CHECK_IN";
    private static final String TEST = FIRE + ".TEST";
    private static final String RETRY = "com.asikon.student.RETRY";
    private static final String EXPIRE = "com.asikon.student.EXPIRE";
    private static final String DECLINE = "com.asikon.student.DECLINE";
    private static final String CHANNEL = "daily-check-ins";
    private static final int NOTIFICATION = 70;
    private static final long RETRY_DELAY_MS = 5 * 60 * 1000L;
    private static final long RING_WINDOW_MS = 45 * 1000L;

    static SharedPreferences preferences(Context context) {
        return context.getSharedPreferences("asikon", Context.MODE_PRIVATE);
    }

    static boolean exactAvailable(Context context) {
        return Build.VERSION.SDK_INT < 31 || context.getSystemService(AlarmManager.class).canScheduleExactAlarms();
    }

    static boolean schedule(Context context) {
        SharedPreferences prefs = preferences(context);
        String time = prefs.getString("time", "");
        if (time.isEmpty()) return false;
        LocalTime selected = LocalTime.parse(time);
        ZonedDateTime now = ZonedDateTime.now(java.time.ZoneId.of(prefs.getString("timezone", "UTC")));
        ZonedDateTime next = now.toLocalDate().atTime(selected).atZone(now.getZone());
        if (!next.isAfter(now)) next = now.toLocalDate().plusDays(1).atTime(selected).atZone(now.getZone());
        long millis = next.toInstant().toEpochMilli();
        prefs.edit().putString("scheduled_at", next.toInstant().toString()).apply();
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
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

    private static PendingIntent eventPending(Context context, String action, int request,
                                               int attempt, String scheduledAt, String owner, boolean test) {
        Intent intent = new Intent(context, DailyAlarm.class).setAction(action)
                .putExtra("attempt", attempt)
                .putExtra("scheduled_at", scheduledAt)
                .putExtra("owner", owner)
                .putExtra("test", test);
        return PendingIntent.getBroadcast(context, request, intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static PendingIntent activityPending(Context context, Class<?> activity, int request,
                                                  int attempt, String scheduledAt, String owner, boolean test) {
        Intent intent = new Intent(context, activity)
                .putExtra("incoming", true)
                .putExtra("attempt", attempt)
                .putExtra("scheduled_at", scheduledAt)
                .putExtra("owner", owner)
                .putExtra("test", test)
                .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(context, request, intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static boolean testReminder(Context context) {
        if (!context.getSystemService(NotificationManager.class).areNotificationsEnabled()) return false;
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        long due = System.currentTimeMillis() + 120000;
        PendingIntent test = pending(context, TEST, 4);
        try {
            if (exactAvailable(context)) alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, due, test);
            else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, due, test);
        } catch (SecurityException e) {
            alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, due, test);
        }
        return true;
    }

    static void pause(Context context) {
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        alarms.cancel(pending(context, TEST, 4));
        alarms.cancel(pending(context, FIRE, 1));
        for (int attempt = 1; attempt <= 2; attempt++) {
            alarms.cancel(eventPending(context, RETRY, 100 + attempt, attempt, "", "", false));
        }
        alarms.cancel(eventPending(context, EXPIRE, 200, 2, "", "", false));
        preferences(context).edit().remove("time").putBoolean("pending_answered", true).apply();
        clearIncoming(context);
    }

    static void clearIncoming(Context context) {
        context.getSystemService(NotificationManager.class).cancel(NOTIFICATION);
    }

    static void markAnswered(Context context, String scheduledAt) {
        SharedPreferences prefs = preferences(context);
        String current = prefs.getString("pending_scheduled_at", "");
        if (scheduledAt != null && !scheduledAt.isEmpty() && !scheduledAt.equals(current)) return;
        prefs.edit().putBoolean("pending_answered", true).apply();
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        for (int attempt = 1; attempt <= 2; attempt++) {
            alarms.cancel(eventPending(context, RETRY, 100 + attempt, attempt, current, "", false));
        }
        alarms.cancel(eventPending(context, EXPIRE, 200, 2, current, "", false));
        clearIncoming(context);
    }

    static void decline(Context context, int attempt, String scheduledAt, String owner, boolean test) {
        if (test || !isCurrent(context, scheduledAt, owner)) {
            clearIncoming(context);
            return;
        }
        recordEvent(context, "declined", attempt, scheduledAt, owner);
        markAnswered(context, scheduledAt);
    }

    static String pendingEvents(Context context) {
        return preferences(context).getString("pending_events", "[]");
    }

    static void acknowledgeEvent(Context context, String eventId) {
        SharedPreferences prefs = preferences(context);
        JSONArray current;
        try {
            current = new JSONArray(prefs.getString("pending_events", "[]"));
        } catch (JSONException error) {
            current = new JSONArray();
        }
        JSONArray remaining = new JSONArray();
        for (int i = 0; i < current.length(); i++) {
            JSONObject item = current.optJSONObject(i);
            if (item != null && !eventId.equals(item.optString("id"))) remaining.put(item);
        }
        prefs.edit().putString("pending_events", remaining.toString()).apply();
    }

    private static void recordEvent(Context context, String status, int attempt, String scheduledAt, String owner) {
        SharedPreferences prefs = preferences(context);
        JSONArray events;
        try {
            events = new JSONArray(prefs.getString("pending_events", "[]"));
        } catch (JSONException error) {
            events = new JSONArray();
        }
        JSONObject event = new JSONObject();
        try {
            event.put("id", UUID.randomUUID().toString());
            event.put("owner", owner);
            event.put("status", status);
            event.put("attempt", attempt);
            event.put("scheduled_at", scheduledAt);
            events.put(event);
            prefs.edit().putString("pending_events", events.toString()).apply();
        } catch (JSONException ignored) {
            // Keep the reminder usable even if local attendance serialization fails.
        }
    }

    private static boolean isCurrent(Context context, String scheduledAt, String owner) {
        SharedPreferences prefs = preferences(context);
        return !prefs.getBoolean("pending_answered", true)
                && scheduledAt != null
                && scheduledAt.equals(prefs.getString("pending_scheduled_at", ""))
                && owner != null
                && owner.equals(prefs.getString("pending_owner", ""));
    }

    private static void scheduleRetry(Context context, int nextAttempt, String scheduledAt, String owner) {
        long due = System.currentTimeMillis() + RETRY_DELAY_MS;
        PendingIntent retry = eventPending(context, RETRY, 100 + nextAttempt, nextAttempt, scheduledAt, owner, false);
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        try {
            if (exactAvailable(context)) alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, due, retry);
            else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, due, retry);
        } catch (SecurityException error) {
            alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, due, retry);
        }
    }

    private static void scheduleExpiry(Context context, String scheduledAt, String owner) {
        long due = System.currentTimeMillis() + RING_WINDOW_MS;
        PendingIntent expire = eventPending(context, EXPIRE, 200, 2, scheduledAt, owner, false);
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        try {
            if (exactAvailable(context)) alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, due, expire);
            else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, due, expire);
        } catch (SecurityException error) {
            alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, due, expire);
        }
    }

    private static void showIncoming(Context context, int attempt, String scheduledAt, String owner, boolean test) {
        if (!test) {
            if (attempt < 2) scheduleRetry(context, attempt + 1, scheduledAt, owner);
            else scheduleExpiry(context, scheduledAt, owner);
        }
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (!manager.areNotificationsEnabled()) return;
        NotificationChannel channel = new NotificationChannel(CHANNEL, "Daily study check-in",
                NotificationManager.IMPORTANCE_HIGH);
        channel.setVibrationPattern(new long[]{0, 450, 350, 450, 350, 450});
        manager.createNotificationChannel(channel);

        PendingIntent accepted = activityPending(context, MainActivity.class, 500 + attempt,
                attempt, scheduledAt, owner, test);
        PendingIntent fullScreen = activityPending(context, IncomingCallActivity.class, 400 + attempt,
                attempt, scheduledAt, owner, test);
        PendingIntent declined = eventPending(context, DECLINE, 300 + attempt,
                attempt, scheduledAt, owner, test);
        Notification.Builder notice = new Notification.Builder(context, CHANNEL)
                .setSmallIcon(android.R.drawable.ic_btn_speak_now)
                .setContentTitle(test ? "Asikon test study call" : "Asikon AI study tutor")
                .setContentText(test ? "Test your daily study-call invitation" : "Your scheduled 15-minute study call is ready")
                .setCategory(Notification.CATEGORY_CALL)
                .setVisibility(Notification.VISIBILITY_PRIVATE)
                .setContentIntent(fullScreen)
                .setFullScreenIntent(fullScreen, true)
                .setAutoCancel(true)
                .setTimeoutAfter(RING_WINDOW_MS);
        if (Build.VERSION.SDK_INT >= 31) {
            Person tutor = new Person.Builder().setName("Asikon AI tutor").setImportant(true).build();
            notice.setStyle(Notification.CallStyle.forIncomingCall(tutor, declined, accepted));
        } else {
            notice.addAction(new Notification.Action.Builder(null, "Decline", declined).build());
            notice.addAction(new Notification.Action.Builder(null, "Answer", accepted).build());
        }
        manager.notify(NOTIFICATION, notice.build());
    }

    @Override public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        SharedPreferences prefs = preferences(context);
        if (DECLINE.equals(action)) {
            decline(context, intent.getIntExtra("attempt", 0), intent.getStringExtra("scheduled_at"),
                    intent.getStringExtra("owner"), intent.getBooleanExtra("test", false));
            return;
        }
        if (EXPIRE.equals(action)) {
            String scheduledAt = intent.getStringExtra("scheduled_at");
            String owner = intent.getStringExtra("owner");
            if (isCurrent(context, scheduledAt, owner)) {
                recordEvent(context, "missed", intent.getIntExtra("attempt", 2), scheduledAt, owner);
                prefs.edit().putBoolean("pending_answered", true).apply();
                clearIncoming(context);
            }
            return;
        }
        if (RETRY.equals(action)) {
            String scheduledAt = intent.getStringExtra("scheduled_at");
            String owner = intent.getStringExtra("owner");
            int attempt = intent.getIntExtra("attempt", 1);
            if (isCurrent(context, scheduledAt, owner)) showIncoming(context, attempt, scheduledAt, owner, false);
            return;
        }
        if (TEST.equals(action)) {
            showIncoming(context, 0, Instant.now().toString(), prefs.getString("owner", ""), true);
            return;
        }
        if (!FIRE.equals(action)) {
            schedule(context);
            return;
        }
        if (prefs.getString("time", "").isEmpty()) return;
        String scheduledAt = prefs.getString("scheduled_at", Instant.now().toString());
        String owner = prefs.getString("owner", "");
        if (owner.isEmpty()) return;
        schedule(context);
        prefs.edit()
                .putString("pending_scheduled_at", scheduledAt)
                .putString("pending_owner", owner)
                .putInt("pending_attempt", 0)
                .putBoolean("pending_answered", false)
                .apply();
        showIncoming(context, 0, scheduledAt, owner, false);
    }
}
