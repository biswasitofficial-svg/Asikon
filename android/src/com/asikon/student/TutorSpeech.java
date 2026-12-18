package com.asikon.student;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import java.util.ArrayList;
import java.util.Locale;

/** All operations run on the activity thread. Recognition lasts for one learner turn. */
final class TutorSpeech implements RecognitionListener {
 interface Result { void accept(String text); }
 interface Playback { void complete(String token, boolean success); }
 private final Activity activity;
 private final Result result;
 private final Result errorResult;
 private final TextToSpeech voice;
 private SpeechRecognizer recognizer;
 private boolean ready;
 private Playback playback;
 private String utteranceId;
 private int utteranceSequence;

 TutorSpeech(Activity activity, Result result, Result errorResult) {
  this.activity=activity;
  this.result=result;
  this.errorResult=errorResult;
  voice=new TextToSpeech(activity, status -> ready=status==TextToSpeech.SUCCESS);
  voice.setOnUtteranceProgressListener(new UtteranceProgressListener(){
   @Override public void onStart(String id){}
   @Override public void onDone(String id){activity.runOnUiThread(()->finished(id,true));}
   @Override public void onError(String id){activity.runOnUiThread(()->finished(id,false));}
  });
 }
 void speak(String text,String language) {
  speak(text,language,"legacy",(token,success)->{if(!success)result.accept("");});
 }
 void speak(String text,String language,String token,Playback reply) {
  stop();
  String id="study-question-"+(++utteranceSequence);
  utteranceId=id;
  playback=(unused,success)->reply.complete(token,success);
  if(!ready || voice.setLanguage(Locale.forLanguageTag(language))<0 ||
     voice.speak(text,TextToSpeech.QUEUE_FLUSH,null,id)==TextToSpeech.ERROR) finished(id,false);
 }
 private void finished(String id,boolean success) {
  if(!id.equals(utteranceId) || playback==null)return;
  Playback callback=playback;
  playback=null;utteranceId=null;
  callback.complete(id,success);
 }
 void listen(String language) {
  stop();
  try {
   recognizer=SpeechRecognizer.createSpeechRecognizer(activity);
   recognizer.setRecognitionListener(this);
   Intent intent=new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
   intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
   intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE,language);
   recognizer.startListening(intent);
  } catch(RuntimeException e) {stop();errorResult.accept("audio-capture");}
 }
 void stop() {
  utteranceId=null;playback=null;
  if(recognizer!=null){recognizer.setRecognitionListener(null);recognizer.cancel();recognizer.destroy();recognizer=null;}
  voice.stop();
 }
 void destroy(){stop();voice.shutdown();}
 public void onResults(Bundle data){
  ArrayList<String> words=data.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
  result.accept(words==null||words.isEmpty()?"":words.get(0));
 }
 public void onError(int error){
  String reason;
  switch(error){
   case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS: reason="not-allowed";break;
   case SpeechRecognizer.ERROR_AUDIO: reason="audio-capture";break;
   case SpeechRecognizer.ERROR_NETWORK:
   case SpeechRecognizer.ERROR_NETWORK_TIMEOUT: reason="network";break;
   case SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED:
   case SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE: reason="language-not-supported";break;
   default: reason="no-speech";
  }
  errorResult.accept(reason);
 }
 public void onReadyForSpeech(Bundle data){}
 public void onBeginningOfSpeech(){}
 public void onRmsChanged(float level){}
 public void onBufferReceived(byte[] data){}
 public void onEndOfSpeech(){}
 public void onPartialResults(Bundle data){}
 public void onEvent(int type,Bundle data){}
}
