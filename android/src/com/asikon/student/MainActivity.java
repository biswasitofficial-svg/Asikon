package com.asikon.student;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Color;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.media.AudioManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.Settings;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import org.json.JSONObject;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Locale;
import java.time.ZoneId;

/** Same Asikon account as the web app; Android provides local speech and reminders. */
public final class MainActivity extends Activity {
 private static final String ORIGIN="https://asikon.asikon.workers.dev";
 private WebView browser;
 private boolean incoming, trusted, voiceAudioRouteSaved, voiceSystemBarsSaved, ttsReady, callReceiverRegistered;
 private int previousAudioMode=AudioManager.MODE_NORMAL;
 private int previousStatusBarColor, previousNavigationBarColor;
 private boolean previousSpeakerphoneOn;
 private PermissionRequest microphone;
 private SpeechRecognizer speechRecognizer;
 private TextToSpeech textToSpeech;
 private String pendingSpeechLanguage="bn-BD";
 private final Handler handler=new Handler(Looper.getMainLooper());
 private final BroadcastReceiver callActionReceiver=new BroadcastReceiver(){
  @Override public void onReceive(Context context,Intent intent){
   if(browser!=null) browser.evaluateJavascript("window.asikonEndStudyCall&&window.asikonEndStudyCall()",null);
  }
 };
 private final Runnable hardStop=()->{
  stopNativeListening();
  if(textToSpeech!=null) textToSpeech.stop();
  if(browser!=null) browser.evaluateJavascript("window.asikonEndStudyCall&&window.asikonEndStudyCall()",null);
  stopStudyCallService();
  restoreVoiceAudioRoute();
  setVoiceSystemBars(false);
 };
 @Override public void onCreate(Bundle state) {
  super.onCreate(state);handleIncomingIntent(getIntent());
  textToSpeech=new TextToSpeech(this,status->ttsReady=status==TextToSpeech.SUCCESS);
  browser=new WebView(this);setContentView(browser);
  browser.getSettings().setJavaScriptEnabled(true);browser.getSettings().setDomStorageEnabled(true);
  browser.getSettings().setAllowFileAccess(false);browser.getSettings().setAllowContentAccess(false);
  browser.getSettings().setMediaPlaybackRequiresUserGesture(false);
  browser.addJavascriptInterface(new Controls(),"AsikonAndroid");
  IntentFilter callFilter=new IntentFilter(StudyCallService.ACTION_END_CALL);
  if(Build.VERSION.SDK_INT>=33) registerReceiver(callActionReceiver,callFilter,Context.RECEIVER_NOT_EXPORTED);
  else registerReceiver(callActionReceiver,callFilter);
  callReceiverRegistered=true;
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
     getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED|android.view.WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON|android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
     if(Build.VERSION.SDK_INT>=27){setShowWhenLocked(false);setTurnScreenOn(false);}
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
 private void handleIncomingIntent(Intent intent){
  incoming=intent!=null&&intent.getBooleanExtra("incoming",false);
  if(incoming){
   DailyAlarm.markAnswered(this,intent.getStringExtra("scheduled_at"));
   getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED|android.view.WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON|android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
   if(Build.VERSION.SDK_INT>=27){setShowWhenLocked(true);setTurnScreenOn(true);}
  }
 }
 private void startStudyCallService(){
  Intent service=new Intent(this,StudyCallService.class).setAction(StudyCallService.ACTION_START);
  try{
   if(Build.VERSION.SDK_INT>=26)startForegroundService(service);else startService(service);
  }catch(Exception error){
   callPage("window.asikonNativeSpeechError&&window.asikonNativeSpeechError('background-call-service-unavailable')");
  }
 }
 private void stopStudyCallService(){
  try{stopService(new Intent(this,StudyCallService.class).setAction(StudyCallService.ACTION_STOP));}catch(Exception ignored){}
 }
 private String setupStatus(){
  JSONObject result=new JSONObject();
  try{
   NotificationManager notifications=getSystemService(NotificationManager.class);
   PowerManager power=getSystemService(PowerManager.class);
   boolean notificationOk=notifications!=null&&notifications.areNotificationsEnabled();
   boolean microphoneOk=checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED;
   boolean fullScreenOk=Build.VERSION.SDK_INT<34||(notifications!=null&&notifications.canUseFullScreenIntent());
   boolean batteryOk=power!=null&&power.isIgnoringBatteryOptimizations(getPackageName());
   boolean banglaTts=ttsReady&&textToSpeech!=null&&textToSpeech.isLanguageAvailable(Locale.forLanguageTag("bn-BD"))>=TextToSpeech.LANG_AVAILABLE;
   boolean englishTts=ttsReady&&textToSpeech!=null&&textToSpeech.isLanguageAvailable(Locale.forLanguageTag("en-US"))>=TextToSpeech.LANG_AVAILABLE;
   result.put("notifications",notificationOk);
   result.put("microphone",microphoneOk);
   result.put("exact_alarm",DailyAlarm.exactAvailable(this));
   result.put("full_screen",fullScreenOk);
   result.put("battery_optimization",batteryOk);
   result.put("speech_recognition",SpeechRecognizer.isRecognitionAvailable(this));
   result.put("bangla_tts",banglaTts);
   result.put("english_tts",englishTts);
  }catch(Exception ignored){}
  return result.toString();
 }
 private void openSetupSettings(){
  runOnUiThread(()->{
   NotificationManager notifications=getSystemService(NotificationManager.class);
   PowerManager power=getSystemService(PowerManager.class);
   if(Build.VERSION.SDK_INT>=33&&notifications!=null&&!notifications.areNotificationsEnabled()){
    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},1);return;
   }
   if(checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED){
    requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},4);return;
   }
   if(Build.VERSION.SDK_INT>=31&&!DailyAlarm.exactAvailable(this)){requestExactAlarm();return;}
   if(Build.VERSION.SDK_INT>=34&&notifications!=null&&!notifications.canUseFullScreenIntent()){
    try{startActivity(new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT,Uri.parse("package:"+getPackageName())));}catch(Exception ignored){}
    return;
   }
   if(power!=null&&!power.isIgnoringBatteryOptimizations(getPackageName())){
    try{startActivity(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS));}catch(Exception ignored){}
    return;
   }
   new AlertDialog.Builder(this).setMessage("Call setup checks are complete. Use Test invitation and Test mic & speaker before your first study call.").setPositiveButton("OK",null).show();
  });
 }
 private void setVoiceSystemBars(boolean active){
  if(active){
   if(!voiceSystemBarsSaved){
    previousStatusBarColor=getWindow().getStatusBarColor();
    previousNavigationBarColor=getWindow().getNavigationBarColor();
    voiceSystemBarsSaved=true;
   }
   getWindow().setStatusBarColor(Color.rgb(8,105,157));
   getWindow().setNavigationBarColor(Color.rgb(4,47,96));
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
 private void restoreVoiceAudioRoute(){
  if(!voiceAudioRouteSaved)return;
  AudioManager audio=(AudioManager)getSystemService(AUDIO_SERVICE);
  if(audio!=null){
   audio.setSpeakerphoneOn(previousSpeakerphoneOn);
   audio.setMode(previousAudioMode);
  }
  voiceAudioRouteSaved=false;
 }
 private void callPage(String script){
  if(browser!=null) browser.post(()->browser.evaluateJavascript(script,null));
 }
 private void startNativeListening(String language){
  if(!trusted)return;
  stopNativeListening();
  if(!SpeechRecognizer.isRecognitionAvailable(this)){
   callPage("window.asikonNativeSpeechError&&window.asikonNativeSpeechError('unavailable')");
   return;
  }
  try{
   speechRecognizer=SpeechRecognizer.createSpeechRecognizer(this);
   speechRecognizer.setRecognitionListener(new RecognitionListener(){
    @Override public void onReadyForSpeech(Bundle params){}
    @Override public void onBeginningOfSpeech(){}
    @Override public void onRmsChanged(float rmsdB){}
    @Override public void onBufferReceived(byte[] buffer){}
    @Override public void onEndOfSpeech(){}
    @Override public void onError(int error){
     stopNativeListening();
     callPage("window.asikonNativeSpeechError&&window.asikonNativeSpeechError("+JSONObject.quote("error-"+error)+")");
    }
    @Override public void onResults(Bundle results){
     ArrayList<String> matches=results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
     stopNativeListening();
     if(matches!=null&&!matches.isEmpty()){
      callPage("window.asikonNativeSpeechResult&&window.asikonNativeSpeechResult("+JSONObject.quote(matches.get(0))+")");
     }else{
      callPage("window.asikonNativeSpeechError&&window.asikonNativeSpeechError('no-result')");
     }
    }
    @Override public void onPartialResults(Bundle partialResults){}
    @Override public void onEvent(int eventType,Bundle params){}
   });
   Intent intent=new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
   intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
   intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE,language);
   intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE,language);
   intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS,1);
   speechRecognizer.startListening(intent);
  }catch(Exception error){
   stopNativeListening();
   callPage("window.asikonNativeSpeechError&&window.asikonNativeSpeechError('unavailable')");
  }
 }
 private void stopNativeListening(){
  if(speechRecognizer!=null){
   try{speechRecognizer.cancel();}catch(Exception ignored){}
   try{speechRecognizer.destroy();}catch(Exception ignored){}
   speechRecognizer=null;
  }
 }
 private boolean sameOrigin(Uri uri){return "https".equals(uri.getScheme())&&Uri.parse(ORIGIN).getHost().equals(uri.getHost())&&uri.getPort()==-1&&uri.getUserInfo()==null;}
 @Override protected void onNewIntent(Intent intent){
  super.onNewIntent(intent);setIntent(intent);
  if(intent.getBooleanExtra("resumeStudyCall",false))return;
  handleIncomingIntent(intent);
  if(incoming&&browser!=null)browser.loadUrl(ORIGIN+"/#chat");
 }
 @Override protected void onResume(){super.onResume();DailyAlarm.schedule(this);}
 @Override protected void onDestroy(){
  handler.removeCallbacks(hardStop);stopNativeListening();
  if(callReceiverRegistered){try{unregisterReceiver(callActionReceiver);}catch(Exception ignored){}callReceiverRegistered=false;}
  if(textToSpeech!=null){textToSpeech.stop();textToSpeech.shutdown();textToSpeech=null;}
  restoreVoiceAudioRoute();setVoiceSystemBars(false);
  if(browser!=null){browser.removeJavascriptInterface("AsikonAndroid");browser.destroy();}
  super.onDestroy();
 }
 @Override public void onRequestPermissionsResult(int request,String[] permissions,int[] results){
  super.onRequestPermissionsResult(request,permissions,results);
  if(request==2&&microphone!=null){if(results.length>0&&results[0]==PackageManager.PERMISSION_GRANTED)microphone.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});else microphone.deny();microphone=null;}
  if(request==1&&results.length>0&&results[0]==PackageManager.PERMISSION_GRANTED)requestExactAlarm();
  if(request==4){callPage("window.dispatchEvent(new Event('asikon:setup-changed'))");}
  if(request==3){
   if(results.length>0&&results[0]==PackageManager.PERMISSION_GRANTED)startNativeListening(pendingSpeechLanguage);
   else callPage("window.asikonNativeSpeechError&&window.asikonNativeSpeechError('microphone-permission-denied')");
  }
 }
 private void requestExactAlarm(){
  if(Build.VERSION.SDK_INT>=31&&!DailyAlarm.exactAvailable(this))new AlertDialog.Builder(this).setMessage("Allow exact alarms for your selected daily study time, or use approximate reminders.").setPositiveButton("Settings",(d,w)->{
   try{startActivity(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,Uri.parse("package:"+getPackageName())));}catch(android.content.ActivityNotFoundException ignored){}
  }).setNegativeButton("Approximate time",null).show();
 }
 final class Controls {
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
  @JavascriptInterface public boolean hasMicrophonePermission(){return trusted&&checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED;}
  @JavascriptInterface public String getSetupStatus(){return trusted?setupStatus():"{}";}
  @JavascriptInterface public void openSetupSettings(){if(trusted)MainActivity.this.openSetupSettings();}
  @JavascriptInterface public String pendingEvents(){return trusted?DailyAlarm.pendingEvents(MainActivity.this):"[]";}
  @JavascriptInterface public void acknowledgeEvent(String eventId){if(trusted&&eventId!=null&&eventId.length()<=64)DailyAlarm.acknowledgeEvent(MainActivity.this,eventId);}
  @JavascriptInterface public void startListening(String language){
   if(!trusted)return;
   pendingSpeechLanguage=("en-US".equals(language)||"bn-BD".equals(language))?language:"bn-BD";
   runOnUiThread(()->{
    if(checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED){
     requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},3);
    }else startNativeListening(pendingSpeechLanguage);
   });
  }
  @JavascriptInterface public void stopListening(){runOnUiThread(()->stopNativeListening());}
  @JavascriptInterface public boolean speak(String text,String language){
   if(!trusted||text==null||text.length()>1200||textToSpeech==null||!ttsReady)return false;
   String speechLanguage=("en-US".equals(language)||"bn-BD".equals(language))?language:"bn-BD";
   runOnUiThread(()->{
    try{
     int availability=textToSpeech.setLanguage(Locale.forLanguageTag(speechLanguage));
     if(availability==TextToSpeech.LANG_MISSING_DATA||availability==TextToSpeech.LANG_NOT_SUPPORTED){
      callPage("window.asikonNativeSpeechError&&window.asikonNativeSpeechError('tts-language-unavailable')");
      return;
     }
     textToSpeech.setOnUtteranceProgressListener(new UtteranceProgressListener(){
      @Override public void onStart(String utteranceId){}
      @Override public void onDone(String utteranceId){callPage("window.asikonNativeSpeechDone&&window.asikonNativeSpeechDone()");}
      @Override public void onError(String utteranceId){callPage("window.asikonNativeSpeechError&&window.asikonNativeSpeechError('tts-error')");}
     });
     int result=textToSpeech.speak(text,TextToSpeech.QUEUE_FLUSH,null,"asikon-study-call");
     if(result==TextToSpeech.ERROR)callPage("window.asikonNativeSpeechError&&window.asikonNativeSpeechError('tts-error')");
    }catch(Exception error){
     callPage("window.asikonNativeSpeechError&&window.asikonNativeSpeechError('tts-error')");
    }
   });
   return true;
  }
  @JavascriptInterface public void stopSpeaking(){if(trusted)runOnUiThread(()->{if(textToSpeech!=null)textToSpeech.stop();});}
  @JavascriptInterface public void voiceStarted(){if(trusted)runOnUiThread(()->{setVoiceSystemBars(true);setVoiceAudioRoute(true);startStudyCallService();handler.removeCallbacks(hardStop);handler.postDelayed(hardStop,900000);});}
  @JavascriptInterface public void setSpeakerEnabled(boolean enabled){if(trusted)runOnUiThread(()->setVoiceAudioRoute(enabled));}
  @JavascriptInterface public void voiceEnded(){if(trusted)runOnUiThread(()->{handler.removeCallbacks(hardStop);stopNativeListening();if(textToSpeech!=null)textToSpeech.stop();stopStudyCallService();restoreVoiceAudioRoute();setVoiceSystemBars(false);});}
 }
}
