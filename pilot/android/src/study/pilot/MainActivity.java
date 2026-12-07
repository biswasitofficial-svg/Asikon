package study.pilot;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.NotificationManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import java.util.Arrays;

public final class MainActivity extends Activity {
    private WebView browser;
    private String origin;
    private boolean incoming;
    private PermissionRequest microphone;

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        incoming = getIntent().getBooleanExtra("incoming", false);
        origin = DailyAlarm.preferences(this).getString("server", "");
        browser = new WebView(this);
        setContentView(browser);
        browser.setFitsSystemWindows(true);
        browser.getSettings().setJavaScriptEnabled(true);
        browser.getSettings().setDomStorageEnabled(true);
        browser.getSettings().setAllowFileAccess(false);
        browser.getSettings().setAllowContentAccess(false);
        browser.getSettings().setMediaPlaybackRequiresUserGesture(false);
        browser.addJavascriptInterface(new Controls(), "StudyAndroid");
        browser.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (sameOrigin(request.getUrl())) return false;
                if (request.isForMainFrame() && "https".equals(request.getUrl().getScheme())) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, request.getUrl())); }
                    catch (android.content.ActivityNotFoundException ignored) {}
                }
                return true;
            }

            @Override public void onPageFinished(WebView view, String url) {
                if (sameOrigin(Uri.parse(url))) showIncoming();
            }

            @Override public void onReceivedError(WebView view, WebResourceRequest request,
                                                   android.webkit.WebResourceError error) {
                if (request.isForMainFrame()) new AlertDialog.Builder(MainActivity.this)
                        .setMessage("The pilot server could not be reached.")
                        .setPositiveButton("Server settings", (dialog, which) -> configure())
                        .setNegativeButton("Close", null).show();
            }
        });
        browser.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest request) {
                if (!sameOrigin(request.getOrigin()) || !Arrays.asList(request.getResources())
                        .contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) { request.deny(); return; }
                if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                    request.grant(new String[] {PermissionRequest.RESOURCE_AUDIO_CAPTURE});
                } else {
                    if (microphone != null) microphone.deny();
                    microphone = request;
                    requestPermissions(new String[] {Manifest.permission.RECORD_AUDIO}, 2);
                }
            }

            @Override public void onPermissionRequestCanceled(PermissionRequest request) {
                if (microphone == request) microphone = null;
            }
        });
        if (origin.isEmpty()) configure();
        else browser.loadUrl(origin + "/");
    }

    private boolean sameOrigin(Uri uri) {
        return !origin.isEmpty() && "https".equals(uri.getScheme())
                && Uri.parse(origin).getEncodedAuthority().equals(uri.getEncodedAuthority());
    }

    private void configure() {
        EditText input = new EditText(this);
        input.setHint("https://your-pilot-server.example");
        input.setText(origin);
        new AlertDialog.Builder(this).setTitle("Pilot server").setView(input)
                .setPositiveButton("Connect", (dialog, which) -> {
                    Uri url = Uri.parse(input.getText().toString().trim());
                    if (!"https".equals(url.getScheme()) || url.getHost() == null || url.getUserInfo() != null
                            || url.getQuery() != null || url.getFragment() != null
                            || !(url.getPath().isEmpty() || "/".equals(url.getPath()))) {
                        new AlertDialog.Builder(this).setMessage("Enter the HTTPS server URL without a path.")
                                .setPositiveButton("Try again", (warning, button) -> configure()).show();
                        return;
                    }
                    String next = "https://" + url.getEncodedAuthority();
                    if (!origin.isEmpty() && !origin.equals(next)) DailyAlarm.pause(this);
                    origin = next;
                    DailyAlarm.preferences(this).edit().putString("server", origin).apply();
                    browser.loadUrl(origin + "/");
                }).setNegativeButton("Cancel", null).show();
    }

    private void showIncoming() {
        if (!incoming || browser.getUrl() == null || !sameOrigin(Uri.parse(browser.getUrl()))) return;
        incoming = false;
        DailyAlarm.clearIncoming(this);
        browser.evaluateJavascript("window.showIncomingCheckIn && window.showIncomingCheckIn()", null);
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        incoming = intent.getBooleanExtra("incoming", false);
        String url = browser.getUrl();
        if (incoming && !origin.isEmpty() && url != null && !"/".equals(Uri.parse(url).getPath()))
            browser.loadUrl(origin + "/");
        else showIncoming();
    }

    @Override protected void onResume() {
        super.onResume();
        DailyAlarm.schedule(this);
    }

    @Override public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(request, permissions, results);
        if (request == 2 && microphone != null) {
            if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED)
                microphone.grant(new String[] {PermissionRequest.RESOURCE_AUDIO_CAPTURE});
            else microphone.deny();
            microphone = null;
        }
        if (request == 1 && results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED)
            requestExactAlarm();
    }

    private void requestExactAlarm() {
        if (Build.VERSION.SDK_INT >= 31 && !DailyAlarm.exactAvailable(this))
            new AlertDialog.Builder(this).setMessage("Allow exact alarms for the selected daily check-in time.")
                    .setPositiveButton("Open settings", (dialog, which) -> {
                        try { startActivity(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
                                Uri.parse("package:" + getPackageName()))); }
                        catch (android.content.ActivityNotFoundException ignored) {}
                    }).setNegativeButton("Use approximate time", null).show();
    }

    final class Controls {
        @JavascriptInterface public String schedule(String value) {
            if (value == null || !value.matches("(?:[01][0-9]|2[0-3]):[0-5][0-9]")) return "Choose a valid time.";
            DailyAlarm.preferences(MainActivity.this).edit().putString("time", value).apply();
            boolean exact = DailyAlarm.schedule(MainActivity.this);
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                        != PackageManager.PERMISSION_GRANTED)
                    requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, 1);
                else requestExactAlarm();
            });
            if (!getSystemService(NotificationManager.class).areNotificationsEnabled())
                return "Saved " + value + ". Enable notifications to receive the check-in.";
            return "Saved " + value + (exact ? " daily." : " daily. Timing may vary until exact alarms are enabled.");
        }

        @JavascriptInterface public String scheduledTime() {
            return DailyAlarm.preferences(MainActivity.this).getString("time", "");
        }

        @JavascriptInterface public void pause() { DailyAlarm.pause(MainActivity.this); }
        @JavascriptInterface public void settings() { runOnUiThread(MainActivity.this::configure); }
    }
}
