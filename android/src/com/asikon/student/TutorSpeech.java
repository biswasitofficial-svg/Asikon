package com.asikon.student;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import java.util.ArrayList;
import java.util.Locale;

/** All operations run on the activity thread. Recognition lasts for one learner turn. */
final class TutorSpeech implements RecognitionListener {
 interface Result { void accept(String text); }
 private final Activity activity;
 private final Result result;
 private final TextToSpeech voice;
 private SpeechRecognizer recognizer;
 private boolean ready;

 TutorSpeech(Activity activity, Result result) {
  this.activity=activity;
  this.result=result;
  voice=new TextToSpeech(activity, status -> ready=status==TextToSpeech.SUCCESS);
 }
 void speak(String text,String language) {
  stop();
  if(!ready || voice.setLanguage(Locale.forLanguageTag(language))<0) {result.accept("");return;}
  voice.speak(text,TextToSpeech.QUEUE_FLUSH,null,"study-question");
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
  } catch(RuntimeException e) {stop();result.accept("");}
 }
 void stop() {
  if(recognizer!=null){recognizer.setRecognitionListener(null);recognizer.cancel();recognizer.destroy();recognizer=null;}
  voice.stop();
 }
 void destroy(){stop();voice.shutdown();}
 public void onResults(Bundle data){
  ArrayList<String> words=data.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
  result.accept(words==null||words.isEmpty()?"":words.get(0));
 }
 public void onError(int error){result.accept("");}
 public void onReadyForSpeech(Bundle data){}
 public void onBeginningOfSpeech(){}
 public void onRmsChanged(float level){}
 public void onBufferReceived(byte[] data){}
 public void onEndOfSpeech(){}
 public void onPartialResults(Bundle data){}
 public void onEvent(int type,Bundle data){}
}
