package com.asikon.student;

import android.app.Activity;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import java.util.ArrayList;
import java.util.Locale;

/** Device speech bridge. Recognition is one learner turn; TTS completion advances the free call loop. */
final class TutorSpeech implements RecognitionListener {
 interface Result { void accept(String text,int error); }
 interface Playback { void complete(boolean success); }
 private final Activity activity;
 private final Result result;
 private final Playback playback;
 private final TextToSpeech voice;
 private SpeechRecognizer recognizer;
 private volatile boolean ready;
 private volatile String activeUtterance;

 TutorSpeech(Activity activity, Result result, Playback playback) {
  this.activity=activity;
  this.result=result;
  this.playback=playback;
  voice=new TextToSpeech(activity, status -> ready=status==TextToSpeech.SUCCESS);
 }
 void speak(String text,String language) {
  stop();
  if(!ready || voice.setLanguage(Locale.forLanguageTag(language))<0) {result.accept("", SpeechRecognizer.ERROR_CLIENT);return;}
  voice.speak(text,TextToSpeech.QUEUE_FLUSH,null,"study-question");
 }
 void speakForCall(String text,String language) {
  stop();
  if(!ready) {playback.complete(false);return;}
  int languageResult=voice.setLanguage(Locale.forLanguageTag(language));
  if(languageResult==TextToSpeech.LANG_MISSING_DATA||languageResult==TextToSpeech.LANG_NOT_SUPPORTED) {
   playback.complete(false);return;
  }
  String utterance="asikon-call-"+System.nanoTime();
  activeUtterance=utterance;
  voice.setOnUtteranceProgressListener(new UtteranceProgressListener() {
   @Override public void onStart(String id) {}
   @Override public void onDone(String id) {if(id.equals(activeUtterance))playback.complete(true);}
   @Override public void onError(String id) {if(id.equals(activeUtterance))playback.complete(false);}
   @Override public void onError(String id,int errorCode) {onError(id);}
  });
  if(voice.speak(text,TextToSpeech.QUEUE_FLUSH,null,utterance)==TextToSpeech.ERROR)playback.complete(false);
 }
 void listen(String language) {
  stop();
  try {
   if(Build.VERSION.SDK_INT>=31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(activity)) {
    recognizer=SpeechRecognizer.createOnDeviceSpeechRecognizer(activity);
   } else {
    recognizer=SpeechRecognizer.createSpeechRecognizer(activity);
   }
   recognizer.setRecognitionListener(this);
   Intent intent=new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
   intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
   intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE,language);
   intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS,false);
   recognizer.startListening(intent);
  } catch(RuntimeException e) {stop();result.accept("", SpeechRecognizer.ERROR_CLIENT);}
 }
 void stop() {
  activeUtterance=null;
  if(recognizer!=null){recognizer.setRecognitionListener(null);recognizer.cancel();recognizer.destroy();recognizer=null;}
  voice.stop();
 }
 void destroy(){stop();voice.shutdown();}
 public void onResults(Bundle data){
  ArrayList<String> words=data.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
  result.accept(words==null||words.isEmpty()?"":words.get(0),0);
 }
 public void onError(int error){result.accept("",error);}
 public void onReadyForSpeech(Bundle data){}
 public void onBeginningOfSpeech(){}
 public void onRmsChanged(float level){}
 public void onBufferReceived(byte[] data){}
 public void onEndOfSpeech(){}
 public void onPartialResults(Bundle data){}
 public void onEvent(int type,Bundle data){}
}
