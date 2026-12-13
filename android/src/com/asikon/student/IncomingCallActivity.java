package com.asikon.student;

import android.app.Activity;
import android.app.NotificationManager;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.Gravity;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

public final class IncomingCallActivity extends Activity {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private Ringtone ringtone;
    private Vibrator vibrator;
    private int attempt;
    private String scheduledAt = "";
    private String owner = "";
    private boolean test;

    private final Runnable dismiss = this::finish;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        readIntent(getIntent());
        showOverLockScreen();
        render();
        startAlert();
        handler.postDelayed(dismiss, 45000L);
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        readIntent(intent);
        handler.removeCallbacks(dismiss);
        handler.postDelayed(dismiss, 45000L);
    }

    private void readIntent(Intent intent) {
        attempt = intent.getIntExtra("attempt", 0);
        scheduledAt = intent.getStringExtra("scheduled_at") == null ? "" : intent.getStringExtra("scheduled_at");
        owner = intent.getStringExtra("owner") == null ? "" : intent.getStringExtra("owner");
        test = intent.getBooleanExtra("test", false);
    }

    private void showOverLockScreen() {
        getWindow().addFlags(
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                        | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
                        | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
        );
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        }
        getWindow().setStatusBarColor(Color.rgb(7, 35, 65));
        getWindow().setNavigationBarColor(Color.rgb(7, 35, 65));
    }

    private void render() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setPadding(32, 48, 32, 48);
        root.setBackgroundColor(Color.rgb(7, 35, 65));

        TextView brand = new TextView(this);
        brand.setText("Asikon");
        brand.setTextColor(Color.WHITE);
        brand.setTextSize(28);
        brand.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        brand.setGravity(Gravity.CENTER);
        root.addView(brand, new LinearLayout.LayoutParams(-1, -2));

        ImageView avatar = new ImageView(this);
        avatar.setImageResource(R.mipmap.asikon);
        avatar.setScaleType(ImageView.ScaleType.CENTER_INSIDE);
        avatar.setPadding(24, 24, 24, 24);
        GradientDrawable avatarBackground = new GradientDrawable();
        avatarBackground.setColor(Color.WHITE);
        avatarBackground.setShape(GradientDrawable.OVAL);
        avatar.setBackground(avatarBackground);
        LinearLayout.LayoutParams avatarParams = new LinearLayout.LayoutParams(150, 150);
        avatarParams.gravity = Gravity.CENTER;
        avatarParams.topMargin = 54;
        avatarParams.bottomMargin = 28;
        root.addView(avatar, avatarParams);

        TextView title = new TextView(this);
        title.setText("Asikon AI Tutor");
        title.setTextColor(Color.WHITE);
        title.setTextSize(25);
        title.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        title.setGravity(Gravity.CENTER);
        root.addView(title, new LinearLayout.LayoutParams(-1, -2));

        TextView subtitle = new TextView(this);
        subtitle.setText(test ? "Test your daily study-call invitation" : "Your 15-minute study session is ready");
        subtitle.setTextColor(Color.rgb(210, 225, 240));
        subtitle.setTextSize(16);
        subtitle.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams subtitleParams = new LinearLayout.LayoutParams(-1, -2);
        subtitleParams.topMargin = 12;
        subtitleParams.bottomMargin = 70;
        root.addView(subtitle, subtitleParams);

        Button answer = new Button(this);
        answer.setText("Answer");
        answer.setTextSize(18);
        answer.setOnClickListener(view -> answerCall());
        LinearLayout.LayoutParams answerParams = new LinearLayout.LayoutParams(-1, 58);
        answerParams.bottomMargin = 14;
        root.addView(answer, answerParams);

        Button decline = new Button(this);
        decline.setText("Decline");
        decline.setTextSize(18);
        decline.setOnClickListener(view -> declineCall());
        root.addView(decline, new LinearLayout.LayoutParams(-1, 58));

        setContentView(root);
    }

    private void startAlert() {
        NotificationManager notifications = getSystemService(NotificationManager.class);
        boolean fullScreenAllowed = Build.VERSION.SDK_INT < 34 || notifications.canUseFullScreenIntent();
        if (fullScreenAllowed) {
            try {
                Uri uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
                ringtone = RingtoneManager.getRingtone(this, uri);
                if (ringtone != null) {
                    if (Build.VERSION.SDK_INT >= 28) ringtone.setLooping(true);
                    ringtone.play();
                }
            } catch (Exception ignored) {
                // Device may not expose a ringtone.
            }
        }
        vibrator = (Vibrator) getSystemService(VIBRATOR_SERVICE);
        if (vibrator != null && vibrator.hasVibrator()) {
            try {
                vibrator.vibrate(VibrationEffect.createWaveform(new long[]{0, 450, 350, 450, 350, 450}, 0));
            } catch (Exception ignored) {
                // Haptics are optional.
            }
        }
    }

    private void answerCall() {
        DailyAlarm.markAnswered(this, scheduledAt);
        stopAlert();
        Intent open = new Intent(this, MainActivity.class)
                .putExtra("incoming", true)
                .putExtra("attempt", attempt)
                .putExtra("scheduled_at", scheduledAt)
                .putExtra("owner", owner)
                .putExtra("test", test)
                .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_NEW_TASK);
        startActivity(open);
        finish();
    }

    private void declineCall() {
        DailyAlarm.decline(this, attempt, scheduledAt, owner, test);
        stopAlert();
        finish();
    }

    private void stopAlert() {
        if (ringtone != null) {
            try { ringtone.stop(); } catch (Exception ignored) {}
            ringtone = null;
        }
        if (vibrator != null) {
            try { vibrator.cancel(); } catch (Exception ignored) {}
        }
    }

    @Override protected void onDestroy() {
        handler.removeCallbacks(dismiss);
        stopAlert();
        super.onDestroy();
    }
}
