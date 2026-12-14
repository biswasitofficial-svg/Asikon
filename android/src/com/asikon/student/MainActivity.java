package com.asikon.student;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.graphics.Color;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.media.AudioManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.view.WindowManager;
import java.util.Arrays;
import java.time.ZoneId;

/** Uses the same Supabase login as the web application. No pilot database. */
public final class MainActivity extends Activity {
 private static final String ORIGIN="https://asikon.asikon.workers.dev";
 private WebView browser;
 private TutorSpeech tutorSpeech;
 private String pendingLanguage;
 private void speechResult(String text, int error) {
  if(trusted && browser!=null)runOnUiThread(()->{if(trusted&&browser!=null)browser.evaluateJavascript("window.onTutorSpeech&&window.onTutorSpeech("+org.json.JSONObject.quote(text)+","+error+")",null);});
 }
 private void speechFinished(boolean success) {
  if(trusted && browser!=null)runOnUiThread(()->{if(trusted&&browser!=null)browser.evaluateJavascript("window.onAsikonCallSpeechDone&&window.onAsikonCallSpeechDone("+success+")",null);});
 }
 private void callPermissionResult(boolean granted) {
  if(trusted && browser!=null)runOnUiThread(()->{if(trusted&&browser!=null)browser.evaluateJavascript("window.onAsikonCallPermission&&window.onAsikonCallPermission("+granted+")",null);});
 }
 private boolean incoming, trusted, voiceAudioRouteSaved, voiceSystemBarsSaved, callPermissionPending, keepScreenOnSaved, previousKeepScreenOn;
 private int previousAudioMode=AudioManager.MODE_NORMAL;
 private int previousStatusBarColor, previousNavigationBarColor;
 private boolean previousSpeakerphoneOn;
 private PermissionRequest microphone;
 private final Handler handler=new Handler(Looper.getMainLooper());
 private final Runnable hardStop=()->{
  if(browser!=null) {browser.loadUrl("about:blank");browser.loadUrl(ORIGIN+"/#chat");}
 };
 private final Runnable callWatchdog=()->{
  tutorSpeech.stop();restoreVoiceAudioRoute();setVoiceSystemBars(false);restoreKeepScreenOn();
  if(trusted&&browser!=null)browser.evaluateJavascript("window.onAsikonNativeCallTimeout&&window.onAsikonNativeCallTimeout()",null);
 };
 @Override public void onCreate(Bundle state) {
  super.onCreate(state);incoming=getIntent().getBooleanExtra("incoming",false);
  tutorSpeech=new TutorSpeech(this,this::speechResult,this::speechFinished);
  browser=new WebView(this);setContentView(browser);
  browser.getSettings().setJavaScriptEnabled(true);browser.getSettings().setDomStorageEnabled(true);
  browser.getSettings().setAllowFileAccess(false);browser.getSettings().setAllowContentAccess(false);
  browser.getSettings().setMediaPlaybackRequiresUserGesture(false);
  browser.addJavascriptInterface(new Controls(),"AsikonAndroid");
  browser.setWebViewClient(new WebViewClient(){
   @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest request){
    if(sameOrigin(request.getUrl())) return false;
    if(request.isForMainFrame()&&"https".equals(request.getUrl().getScheme())) {
     try{startActivity(new Intent(Intent.ACTION_VIEW,request.getUrl()));}catch(android.content.ActivityNotFoundException ignored){}
    }
    return true;
   }
   @Override public void onPageStarted(WebView view,String url,android.graphics.Bitmap icon){trusted=sameOrigin(Uri.parse(url));}
   @Override public void onPageFinished(WebView view,String url){
    if(incoming&&sameOrigin(Uri.parse(url))) {
     incoming=false;DailyAlarm.clearIncoming(MainActivity.this);
     browser.evaluateJavascript("if(window.showIncomingCheckIn){window.showIncomingCheckIn()}else{document.addEventListener('asikon:ready',function once(){document.removeEventListener('asikon:ready',once);window.showIncomingCheckIn&&window.showIncomingCheckIn()})}",null);
    }
   }
   @Override public void onReceivedError(WebView view,WebResourceRequest request,android.webkit.WebResourceError error){
    if(request.isForMainFrame()) new AlertDialog.Builder(MainActivity.this).setMessage("Asikon could not connect. Check your internet connection.").setPositiveButton("Retry",(d,w)->browser.loadUrl(ORIGIN+"/")).setNegativeButton("Close",null).show();
   }
  });
  browser.setWebChromeClient(new WebChromeClient(){
   @Override public void onPermissionRequest(PermissionRequest request){
    if(!sameOrigin(request.getOrigin())||!Arrays.asList(request.getResources()).contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)){request.deny();return;}
    if(checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED) request.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
    else {if(microphone!=null)microphone.deny();microphone=request;requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},2);}
   }
   @Override public void onPermissionRequestCanceled(PermissionRequest request){if(microphone==request)microphone=null;}
  });
  browser.loadUrl(ORIGIN+"/");
 }
 private void setVoiceSystemBars(boolean active){
  if(active){
   if(!voiceSystemBarsSaved){
    previousStatusBarColor=getWindow().getStatusBarColor();
    previousNavigationBarColor=getWindow().getNavigationBarColor();
    voiceSystemBarsSaved=true;
   }
   getWindow().setStatusBarColor(Color.rgb(13,20,42));
   getWindow().setNavigationBarColor(Color.rgb(13,20,42));
   if(Build.VERSION.SDK_INT>=29){
    getWindow().setStatusBarContrastEnforced(false);
    getWindow().setNavigationBarContrastEnforced(false);
   }
  }else if(voiceSystemBarsSaved){
   getWindow().setStatusBarColor(previousStatusBarColor);
   getWindow().setNavigationBarColor(previousNavigationBarColor);
   voiceSystemBarsSaved=false;
  }
 }
 private void setVoiceAudioRoute(boolean speaker){
  AudioManager audio=(AudioManager)getSystemService(AUDIO_SERVICE);
  if(audio==null)return;
  if(!voiceAudioRouteSaved){
   previousAudioMode=audio.getMode();
   previousSpeakerphoneOn=audio.isSpeakerphoneOn();
   voiceAudioRouteSaved=true;
  }
  audio.setMode(AudioManager.MODE_IN_COMMUNICATION);
  audio.setSpeakerphoneOn(speaker);
 }
 private void saveKeepScreenOn(){if(!keepScreenOnSaved){previousKeepScreenOn=(getWindow().getAttributes().flags&WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)!=0;keepScreenOnSaved=true;}getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);}
 private void restoreKeepScreenOn(){if(!keepScreenOnSaved)return;if(previousKeepScreenOn)getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);keepScreenOnSaved=false;}
 private void restoreVoiceAudioRoute(){
  if(!voiceAudioRouteSaved)return;
  AudioManager audio=(AudioManager)getSystemService(AUDIO_SERVICE);
  if(audio!=null){
   audio.setSpeakerphoneOn(previousSpeakerphoneOn);
   audio.setMode(previousAudioMode);
  }
  voiceAudioRouteSaved=false;
 }
 private boolean sameOrigin(Uri uri){return "https".equals(uri.getScheme())&&Uri.parse(ORIGIN).getHost().equals(uri.getHost())&&uri.getPort()==-1&&uri.getUserInfo()==null;}
 @Override protected void onNewIntent(Intent intent){super.onNewIntent(intent);setIntent(intent);incoming=intent.getBooleanExtra("incoming",false);if(incoming)browser.loadUrl(ORIGIN+"/#chat");}
 @Override protected void onResume(){super.onResume();DailyAlarm.schedule(this);}
 @Override protected void onStop(){tutorSpeech.stop();super.onStop();}
 @Override protected void onDestroy(){tutorSpeech.destroy();handler.removeCallbacks(hardStop);handler.removeCallbacks(callWatchdog);restoreVoiceAudioRoute();setVoiceSystemBars(false);restoreKeepScreenOn();if(browser!=null){browser.removeJavascriptInterface("AsikonAndroid");browser.destroy();}super.onDestroy();}
 @Override public void onRequestPermissionsResult(int request,String[] permissions,int[] results){
  super.onRequestPermissionsResult(request,permissions,results);
  if(request==4){callPermissionPending=false;callPermissionResult(results.length>0&&results[0]==PackageManager.PERMISSION_GRANTED);}
  if(request==3 && pendingLanguage!=null){
   String language=pendingLanguage;pendingLanguage=null;
   if(trusted && results.length>0 && results[0]==PackageManager.PERMISSION_GRANTED)tutorSpeech.listen(language);
   else speechResult("", android.speech.SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS);
  }
  if(request==2&&microphone!=null){if(results.length>0&&results[0]==PackageManager.PERMISSION_GRANTED)microphone.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});else microphone.deny();microphone=null;}
  if(request==1&&results.length>0&&results[0]==PackageManager.PERMISSION_GRANTED)requestExactAlarm();
 }
 private void requestExactAlarm(){
  if(Build.VERSION.SDK_INT>=31&&!DailyAlarm.exactAvailable(this))new AlertDialog.Builder(this).setMessage("Allow exact alarms for your selected daily study time, or use approximate reminders.").setPositiveButton("Settings",(d,w)->{
   try{startActivity(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,Uri.parse("package:"+getPackageName())));}catch(android.content.ActivityNotFoundException ignored){}
  }).setNegativeButton("Approximate time",null).show();
 }
 final class Controls {
  @JavascriptInterface public boolean speakTutor(String text,String language){
   if(!trusted||text==null||language==null||text.length()>2000)return false;
   runOnUiThread(()->{if(trusted)tutorSpeech.speak(text,language);});return true;
  }
  @JavascriptInterface public boolean listenTutor(String language){
   if(!trusted||language==null||!android.speech.SpeechRecognizer.isRecognitionAvailable(MainActivity.this))return false;
   runOnUiThread(()->{
    if(!trusted)return;
    if(checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED)tutorSpeech.listen(language);
    else {pendingLanguage=language;requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},3);}
   });return true;
  }
  @JavascriptInterface public void stopTutorSpeech(){runOnUiThread(()->{pendingLanguage=null;tutorSpeech.stop();});}
  @JavascriptInterface public boolean hasMicrophonePermission(){return trusted&&checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED;}
  @JavascriptInterface public boolean requestCallMicrophone(){
   if(!trusted)return false;
   if(checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED)return true;
   runOnUiThread(()->{if(!trusted||callPermissionPending)return;callPermissionPending=true;requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},4);});
   return false;
  }
  @JavascriptInterface public boolean speakCall(String text,String language){
   if(!trusted||text==null||language==null||text.length()>900)return false;
   runOnUiThread(()->{if(trusted)tutorSpeech.speakForCall(text,language);});return true;
  }
  @JavascriptInterface public void stopCallAudio(){if(trusted)runOnUiThread(()->{pendingLanguage=null;tutorSpeech.stop();});}
  @JavascriptInterface public void setCallSpeakerEnabled(boolean enabled){if(trusted)runOnUiThread(()->setVoiceAudioRoute(enabled));}
  @JavascriptInterface public void callStarted(){if(trusted)runOnUiThread(()->{saveKeepScreenOn();setVoiceSystemBars(true);setVoiceAudioRoute(true);handler.removeCallbacks(callWatchdog);handler.postDelayed(callWatchdog,900000);});}
  @JavascriptInterface public void callEnded(){if(trusted)runOnUiThread(()->{handler.removeCallbacks(callWatchdog);tutorSpeech.stop();restoreVoiceAudioRoute();setVoiceSystemBars(false);restoreKeepScreenOn();});}

  @JavascriptInterface public String schedule(String time,String timezone,String owner){
   if(!trusted||time==null||!time.matches("(?:[01][0-9]|2[0-3]):[0-5][0-9]")||owner==null||!owner.matches("[a-fA-F0-9-]{36}"))return "Invalid schedule.";
   try{ZoneId.of(timezone);}catch(Exception error){return "Invalid timezone.";}
   boolean changed=!time.equals(DailyAlarm.preferences(MainActivity.this).getString("time",""))||!timezone.equals(DailyAlarm.preferences(MainActivity.this).getString("timezone",""))||!owner.equals(DailyAlarm.preferences(MainActivity.this).getString("owner",""));
   if(changed)DailyAlarm.pause(MainActivity.this);
   DailyAlarm.preferences(MainActivity.this).edit().putString("time",time).putString("timezone",timezone).putString("owner",owner).apply();
   boolean exact=DailyAlarm.schedule(MainActivity.this);
   if(changed)runOnUiThread(()->{
    if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},1);
    else requestExactAlarm();
   });
   return exact?"Daily invitation scheduled.":"Approximate daily invitation scheduled.";
  }
  @JavascriptInterface public boolean testReminder(String owner){
   return trusted && owner!=null && owner.equals(DailyAlarm.preferences(MainActivity.this).getString("owner","")) && DailyAlarm.testReminder(MainActivity.this);
  }
  @JavascriptInterface public void pause(){if(trusted)DailyAlarm.pause(MainActivity.this);}
  @JavascriptInterface public void voiceStarted(){if(trusted)runOnUiThread(()->{setVoiceSystemBars(true);setVoiceAudioRoute(true);handler.removeCallbacks(hardStop);handler.postDelayed(hardStop,900000);});}
  @JavascriptInterface public void setSpeakerEnabled(boolean enabled){if(trusted)runOnUiThread(()->setVoiceAudioRoute(enabled));}
  @JavascriptInterface public void voiceEnded(){if(trusted)runOnUiThread(()->{handler.removeCallbacks(hardStop);restoreVoiceAudioRoute();setVoiceSystemBars(false);});}
 }
}
