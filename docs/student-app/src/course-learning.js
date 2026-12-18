import { client, checked } from "./cloud.js";

let boundRoot = null;
let context = {};
let recognition = null;
let activeVivaForm = null;
let quizTimer = null;

const isBangla = (locale) => locale === "bn";
const label = (locale, en, bn) => isBangla(locale) ? bn : en;
function localized(rows, key, id, locale, field, fallback = "") {
  const preferred = (rows || []).find(row => row[key] === id && row.locale === locale);
  const alternate = (rows || []).find(row => row[key] === id && row.locale === "en");
  const any = (rows || []).find(row => row[key] === id);
  return preferred?.[field] || alternate?.[field] || any?.[field] || fallback;
}
const safeDate = (value) => {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString(
    isBangla(context.getLocale?.()) ? "bn-BD" : "en-US",
    { dateStyle: "medium", timeStyle: "short" },
  );
};

function quizRunner(data, session, locale, escape) {
  const manifest = Array.isArray(session.question_manifest) ? session.question_manifest : [];
  const answers = data.course_quiz_answers || [];
  const drafts = data.course_quiz_drafts || [];
  const answeredCount = manifest.filter(q => answers.some(a =>
    a.session_id === session.id && a.question_id_snapshot === q.id
  )).length;
  const questionMarkup = manifest.map((question, index) => {
    const answer = answers.find(a => a.session_id === session.id && a.question_id_snapshot === question.id);
    const draft = drafts.find(a => a.session_id === session.id && a.question_id_snapshot === question.id);
    const selected = answer?.selected_option || draft?.selected_option || "";
    const options = (question.options || []).map(option =>
      '<label class="course-mcq-option"><input type="radio" name="answer-' + escape(session.id) + '-' + escape(question.id) +
      '" value="' + escape(option.id) + '" data-course-quiz-draft data-session-id="' + escape(session.id) +
      '" data-question-id="' + escape(question.id) + '"' + (selected === option.id ? " checked" : "") +
      (answer ? " disabled" : "") + '><span><b>' + escape(option.id) + '</b> ' + escape(option.text) + '</span></label>'
    ).join("");
    const result = answer
      ? '<div class="course-mcq-result ' + (answer.is_correct ? "correct" : "incorrect") + '">' +
        '<strong>' + (answer.is_correct ? label(locale,"Correct answer","সঠিক উত্তর") : label(locale,"Incorrect answer","ভুল উত্তর")) +
        '</strong><p>' + escape(question.explanation || "") + '</p></div>'
      : '<div class="course-mcq-actions"><span class="small" data-quiz-save-status>' +
        (draft ? label(locale,"Draft saved","উত্তর সংরক্ষিত") : label(locale,"Choose an option; it autosaves","একটি উত্তর নির্বাচন করুন; স্বয়ংক্রিয়ভাবে সংরক্ষিত হবে")) +
        '</span><button type="button" class="primary" data-course-quiz-submit data-session-id="' + escape(session.id) +
        '" data-question-id="' + escape(question.id) + '"' + (!selected ? " disabled" : "") + '>' +
        label(locale,"Submit answer","উত্তর জমা দিন") + '</button></div>';
    return '<article class="course-mcq-question" data-course-quiz-question="' + escape(session.id) + ':' + escape(question.id) + '">' +
      '<span class="course-catalog-eyebrow">' + label(locale,"QUESTION","প্রশ্ন") + ' ' + (index + 1) + '</span>' +
      '<h4>' + escape(question.prompt) + '</h4><div class="course-mcq-options">' + options + '</div>' + result + '</article>';
  }).join("");
  const canFinalize = answeredCount === manifest.length;
  return '<section class="course-quiz-runner">' +
    '<div class="course-quiz-runner-head"><div><span class="course-catalog-eyebrow">' + label(locale,"ACTIVE ASSESSMENT","চলমান মূল্যায়ন") +
    '</span><h4>' + escape(session.quiz_title_snapshot) + '</h4><p>' + escape(session.topic_title_snapshot) + '</p></div>' +
    '<div class="course-quiz-clock"><span>' + label(locale,"Time remaining","সময় বাকি") + '</span><strong data-course-quiz-countdown data-deadline="' +
    escape(session.deadline_at) + '">--:--</strong></div></div>' +
    '<p class="small">' + answeredCount + '/' + manifest.length + ' ' + label(locale,"answers submitted","টি উত্তর জমা হয়েছে") +
    ' · ' + label(locale,"Deadline is enforced by the server","সার্ভারের নির্ধারিত সময় অনুযায়ী পরীক্ষা শেষ হবে") + '</p>' +
    questionMarkup +
    '<div class="course-quiz-finish"><button type="button" class="primary" data-course-quiz-finalize data-session-id="' +
    escape(session.id) + '"' + (!canFinalize ? " disabled" : "") + '>' + label(locale,"Finish assessment","পরীক্ষা শেষ করুন") +
    '</button><span class="small">' + (canFinalize ? label(locale,"All answers are saved.","সব উত্তর সংরক্ষিত হয়েছে।") :
      label(locale,"Submit every answer or wait for the deadline.","সব উত্তর জমা দিন অথবা সময় শেষ হওয়া পর্যন্ত অপেক্ষা করুন।")) + '</span></div>' +
    '</section>';
}

function vivaForm(prompt, course, topic, locale, escape) {
  const defaultLanguage = isBangla(locale) && prompt.prompt_bn ? "bn" : "en";
  return '<form class="course-viva-card" data-course-viva-form data-course-id="' + escape(course.id) +
    '" data-topic-id="' + escape(topic.id) + '" data-prompt-id="' + escape(prompt.id) + '" data-transcript-source="manual">' +
    '<div class="course-viva-heading"><div><span class="course-catalog-eyebrow">' + label(locale,"ORAL ASSESSMENT","মৌখিক মূল্যায়ন") +
    '</span><h4>' + label(locale,"Voice viva","ভয়েস ভাইভা") + '</h4></div><span class="course-demo-badge">Assisted Demo</span></div>' +
    '<p class="course-viva-objective"><strong>' + label(locale,"Learning objective:","শেখার লক্ষ্য:") + '</strong> ' + escape(prompt.learning_objective) + '</p>' +
    '<p class="course-viva-prompt">' + escape(defaultLanguage === "bn" && prompt.prompt_bn ? prompt.prompt_bn : prompt.prompt_en) + '</p>' +
    '<div class="course-viva-controls"><label>' + label(locale,"Answer language","উত্তরের ভাষা") +
    '<select name="language" data-viva-language><option value="en"' + (defaultLanguage === "en" ? " selected" : "") +
    '>English</option><option value="bn"' + (defaultLanguage === "bn" ? " selected" : "") + '>বাংলা</option></select></label>' +
    '<button type="button" data-course-viva-read>' + label(locale,"Read prompt aloud","প্রশ্নটি শুনুন") + '</button>' +
    '<button type="button" data-course-viva-start>' + label(locale,"Start microphone","মাইক্রোফোন চালু") + '</button>' +
    '<button type="button" data-course-viva-stop disabled>' + label(locale,"Mute / pause mic","মাইক বন্ধ / বিরতি") + '</button>' +
    '<button type="button" data-course-viva-hangup disabled>' + label(locale,"Hang up","বন্ধ করুন") + '</button></div>' +
    '<p class="course-viva-status" data-viva-status role="status">' +
    label(locale,"Microphone has not started. You can type a transcript for an Assisted Demo.","মাইক্রোফোন চালু হয়নি। Assisted Demo-এর জন্য ট্রান্সক্রিপ্ট লিখতে পারেন।") +
    '</p>' +
    '<label class="course-viva-transcript">' + label(locale,"Recognized transcript (review and edit before confirming)","শনাক্ত করা বক্তব্য (নিশ্চিত করার আগে যাচাই ও সম্পাদনা করুন)") +
    '<textarea name="transcript" rows="4" maxlength="3000" required data-viva-transcript placeholder="' +
    label(locale,"Your spoken answer will appear here...","আপনার বলা উত্তর এখানে দেখা যাবে...") + '"></textarea></label>' +
    '<label class="course-viva-confirm"><input type="checkbox" name="transcript_confirmed" required> ' +
    label(locale,"I have reviewed and confirmed this transcript.","আমি ট্রান্সক্রিপ্টটি যাচাই করে নিশ্চিত করেছি।") + '</label>' +
    '<label>' + label(locale,"How confident are you?","নিজের উত্তরে কতটা আত্মবিশ্বাসী?") +
    '<select name="confidence"><option value="">—</option><option value="1">1 · ' + label(locale,"Low","কম") +
    '</option><option value="2">2</option><option value="3">3 · ' + label(locale,"Medium","মাঝারি") +
    '</option><option value="4">4</option><option value="5">5 · ' + label(locale,"High","বেশি") + '</option></select></label>' +
    '<p class="course-demo-disclosure">' + label(locale,
      "Assisted Demo: browser speech recognition captures your words; local browser text-to-speech can read the prompt. A transparent topic keyword rubric scores the confirmed transcript. ASIKON does not store audio, but the browser speech provider may process it. No paid AI grader or fabricated speech is used.",
      "Assisted Demo: ব্রাউজারের speech recognition আপনার কথা লিখে নেয়; browser text-to-speech প্রশ্ন পড়ে শোনাতে পারে। নিশ্চিত করা ট্রান্সক্রিপ্ট স্বচ্ছ keyword rubric দিয়ে মূল্যায়ন হয়। ASIKON অডিও সংরক্ষণ করে না, তবে ব্রাউজারের speech provider অডিও প্রক্রিয়া করতে পারে। কোনো paid AI grader বা বানানো বক্তব্য ব্যবহার হয় না।") +
    '</p><button type="submit" class="primary">' + label(locale,"Evaluate and generate homework","মূল্যায়ন করুন ও হোমওয়ার্ক তৈরি করুন") + '</button></form>';
}

function masteryMarkup(row, locale, escape) {
  if (!row) return '<p class="course-insufficient-evidence">' +
    label(locale,"Not enough assessment evidence yet. Lesson completion alone does not mean mastery.","এখনো যথেষ্ট মূল্যায়ন-প্রমাণ নেই। শুধু লেসন শেষ করলেই দক্ষতা অর্জিত হয় না।") +
    '</p>';
  const score = row.mastery_score === null || row.mastery_score === undefined ? null : Number(row.mastery_score);
  const status = {
    mastered: label(locale,"Mastered","দক্ষতা অর্জিত"),
    developing: label(locale,"Developing","উন্নতি হচ্ছে"),
    needs_review: label(locale,"Needs review","পুনরায় পড়া প্রয়োজন"),
    insufficient_evidence: label(locale,"Insufficient evidence","পর্যাপ্ত প্রমাণ নেই"),
  }[row.mastery_status] || row.mastery_status;
  return '<div class="course-mastery-card"><div class="course-mastery-score"><strong>' +
    (score === null ? "—" : score + "%") + '</strong><span>' + escape(status) + '</span></div>' +
    '<div class="course-mastery-details"><span>' + label(locale,"MCQ accuracy","MCQ সঠিকতার হার") + ': ' + Number(row.mcq_accuracy || 0) + '%</span>' +
    '<span>' + label(locale,"Oral accuracy","মৌখিক মূল্যায়ন") + ': ' + Number(row.viva_accuracy || 0) + '%</span>' +
    '<span>' + label(locale,"Uncertain answers","অনিশ্চিত উত্তর") + ': ' + Number(row.uncertain_viva || 0) + '</span>' +
    '<span>' + label(locale,"Repeated mistakes","পুনরাবৃত্ত ভুল") + ': ' + Number(row.repeated_mistakes || 0) + '</span>' +
    '<span>' + label(locale,"Self-confidence (average)","নিজের আত্মবিশ্বাস (গড়)") + ': ' +
    (row.average_confidence === null ? "—" : Number(row.average_confidence).toFixed(1) + "/5") + '</span></div></div>';
}

function homeworkMarkup(tasks, locale, escape) {
  if (!tasks.length) return '<p class="course-insufficient-evidence">' +
    label(locale,"No saved homework yet. Complete a voice viva to generate your next-day task.","এখনো হোমওয়ার্ক নেই। ভয়েস ভাইভা শেষ করলে পরবর্তী দিনের কাজ তৈরি হবে।") + '</p>';
  return tasks.map(task => '<article class="course-homework-card"><div class="course-homework-meta"><span>' +
    label(locale,"Due","জমা") + ': ' + escape(task.due_date) + '</span><span>' + task.minutes + ' ' +
    label(locale,"minutes","মিনিট") + '</span><span class="course-homework-status">' + escape(task.status) + '</span></div>' +
    '<h4>' + escape(task.title) + '</h4><p>' + escape(task.reason) + '</p><p><strong>' +
    label(locale,"Expected outcome:","প্রত্যাশিত ফলাফল:") + '</strong> ' + escape(task.expected_outcome) + '</p>' +
    (task.status === "planned" ? '<button type="button" data-course-homework-complete data-homework-id="' + escape(task.id) +
      '">' + label(locale,"Mark homework complete","হোমওয়ার্ক সম্পন্ন করুন") + '</button>' : '') +
    '</article>').join("");
}

export function renderCourseLearningWorkspace(data, course, locale, escape) {
  const enrollments = data.course_enrollments || [];
  const enrolled = enrollments.some(e => e.course_id === course.id && e.status === "active");
  if (!enrolled) return "";
  const topics = (data.course_topics || []).filter(t => t.course_id === course.id).sort((a,b)=>a.sort_order-b.sort_order);
  const quizzes = (data.course_quizzes || []).filter(q => q.course_id === course.id && q.status === "published");
  const prompts = (data.course_viva_prompts || []).filter(p => p.course_id === course.id && p.status === "published");
  const sessions = (data.course_quiz_sessions || []).filter(s => s.course_id === course.id);
  const attempts = (data.course_viva_attempts || []).filter(a => a.course_id === course.id);
  const homework = (data.course_homework || []).filter(h => h.course_id === course.id).sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)));
  const mastery = data.course_topic_mastery || [];
  const topicMarkup = topics.map(topic => {
    const topicQuizzes = quizzes.filter(q => q.topic_id === topic.id);
    const topicPrompts = prompts.filter(p => p.topic_id === topic.id);
    const topicAttempts = attempts.filter(a => a.topic_id === topic.id);
      const masteryRow = mastery.find(m => m.topic_id === topic.id);
    const quizMarkup = topicQuizzes.map(quiz => {
      const quizSessions = sessions.filter(s => s.quiz_id_snapshot === quiz.id).sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)));
      const active = quizSessions.find(s => s.status === "in_progress");
      const latest = quizSessions[0];
      if (active) return quizRunner(data,active,locale,escape);
      return '<div class="course-quiz-card"><div><span class="course-catalog-eyebrow">' +
        label(locale,"MCQ ASSESSMENT","MCQ মূল্যায়ন") + '</span><h4>' + escape(quiz.title) + '</h4><p>' +
        quizSessions.length + ' ' + label(locale,"saved attempts","টি সংরক্ষিত পরীক্ষা") + ' · ' +
        Math.round(quiz.duration_seconds/60) + ' ' + label(locale,"minutes","মিনিট") + '</p>' +
        (latest && latest.status !== "in_progress" ? '<p class="course-quiz-last-score">' +
          label(locale,"Latest result","সর্বশেষ ফলাফল") + ': ' + Number(latest.score || 0) + '/' +
          Number(latest.total_points_snapshot || 0) + ' · ' + escape(latest.status) + '</p>' : '') +
        '</div><button type="button" class="primary" data-course-quiz-start data-quiz-id="' + escape(quiz.id) + '">' +
        label(locale,"Start MCQ","MCQ শুরু করুন") + '</button></div>';
    }).join("");
    const vivaMarkup = topicPrompts.map(prompt => vivaForm(prompt,course,topic,locale,escape)).join("");
    const lastAttempt = topicAttempts[0] || attempts.filter(a=>a.topic_title_snapshot===localized(data.course_topic_localizations,"topic_id",topic.id,locale,"title",topic.slug))[0];
    return '<article class="course-learning-topic"><div class="course-learning-topic-head"><div><span class="course-catalog-eyebrow">' +
      label(locale,"TOPIC MASTERY","টপিক দক্ষতা") + '</span><h4>' +
      escape(localized(data.course_topic_localizations,"topic_id",topic.id,locale,"title",topic.slug)) +
      '</h4></div></div>' + masteryMarkup(masteryRow,locale,escape) +
      (quizMarkup || '<p class="course-insufficient-evidence">' + label(locale,"MCQ assessment is being prepared.","MCQ মূল্যায়ন প্রস্তুত হচ্ছে।") + '</p>') +
      (vivaMarkup || '<p class="course-insufficient-evidence">' + label(locale,"Voice viva is being prepared.","ভয়েস ভাইভা প্রস্তুত হচ্ছে।") + '</p>') +
      (lastAttempt ? '<div class="course-last-viva"><strong>' + label(locale,"Last oral result","সর্বশেষ মৌখিক ফলাফল") + ': ' + escape(lastAttempt.outcome) +
        '</strong><p>' + escape(lastAttempt.feedback) + '</p></div>' : '') +
      '</article>';
  }).join("");
  const plannedHomework = homework.filter(h=>h.status==="planned");
  const currentTopicIds = new Set(topics.map(t=>t.id));
  const orphanSessions = sessions.filter(s=>!s.topic_id || !currentTopicIds.has(s.topic_id));
  const orphanAttempts = attempts.filter(a=>!a.topic_id || !currentTopicIds.has(a.topic_id));
  const orphanHistory = orphanSessions.length || orphanAttempts.length
    ? '<section class="course-assessment-history"><h3>' + label(locale,"Saved assessment history","সংরক্ষিত মূল্যায়নের ইতিহাস") + '</h3>' +
      orphanSessions.map(s=>'<p>' + escape(s.quiz_title_snapshot) + ' · ' + escape(s.topic_title_snapshot) + ' · ' +
        escape(s.status) + (s.score===null ? '' : ' · ' + Number(s.score) + '/' + Number(s.total_points_snapshot)) + '</p>').join("") +
      orphanAttempts.map(a=>'<p>' + escape(a.topic_title_snapshot) + ' · ' + escape(a.outcome) + ' · ' + escape(a.feedback) + '</p>').join("") +
      '</section>' : '';
  return '<section class="course-learning-loop"><div class="course-detail-section-head"><div><span class="course-catalog-eyebrow">' +
    label(locale,"CONNECTED LEARNING WORKFLOW","সংযুক্ত শেখার ধাপ") + '</span><h3>' +
    label(locale,"Assess, understand and improve","মূল্যায়ন, বোঝা ও উন্নতি") + '</h3><p>' +
    label(locale,"MCQ results and confirmed oral transcripts create topic evidence, personalized feedback and saved next-day homework.","MCQ ফলাফল ও নিশ্চিত মৌখিক ট্রান্সক্রিপ্ট থেকে টপিক-ভিত্তিক প্রমাণ, ব্যক্তিগত ফিডব্যাক এবং পরবর্তী দিনের হোমওয়ার্ক তৈরি হয়।") +
    '</p></div></div>' + (topicMarkup || '<p class="course-insufficient-evidence">' +
      label(locale,"Topic assessments are not available yet.","টপিক মূল্যায়ন এখনো পাওয়া যাচ্ছে না।") + '</p>') +
    '<section class="course-homework-section"><div class="course-detail-section-head"><div><span class="course-catalog-eyebrow">' +
    label(locale,"PERSONALIZED FOLLOW-UP","ব্যক্তিগত পরবর্তী কাজ") + '</span><h3>' +
    label(locale,"Next-day homework","পরবর্তী দিনের হোমওয়ার্ক") + '</h3></div><span class="course-module-count">' +
    plannedHomework.length + ' ' + label(locale,"pending","বাকি") + '</span></div>' +
    homeworkMarkup(homework,locale,escape) + '</section>' +
    orphanHistory +
    '<p class="course-demo-disclosure">' + label(locale,
      "Assessment records are saved to your authenticated account. Mastery is calculated only from MCQ and oral evidence; lesson completion does not award mastery.",
      "মূল্যায়নের তথ্য আপনার লগইন করা অ্যাকাউন্টে সংরক্ষিত হয়। দক্ষতা শুধু MCQ ও মৌখিক প্রমাণ থেকে হিসাব হয়; লেসন শেষ করলেই দক্ষতা দেওয়া হয় না।") +
    '</p></section>';
}

function setStatus(form,message) {
  const status=form?.querySelector("[data-viva-status]");
  if(status) status.textContent=message;
}

function stopRecognition(mode="stop") {
  if (!recognition) return;
  try {
    if (mode==="abort") recognition.abort();
    else recognition.stop();
  } catch {}
  recognition=null;
  if (activeVivaForm) {
    const start=activeVivaForm.querySelector("[data-course-viva-start]");
    const stop=activeVivaForm.querySelector("[data-course-viva-stop]");
    const hangup=activeVivaForm.querySelector("[data-course-viva-hangup]");
    if(start) start.disabled=false;
    if(stop) stop.disabled=true;
    if(hangup) hangup.disabled=true;
  }
  activeVivaForm=null;
}

function startRecognition(form) {
  stopRecognition("abort");
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    form.dataset.transcriptSource="manual";
    setStatus(form,"Live speech recognition is not supported in this browser. You may type a transcript; the result will remain an Assisted Demo.");
    return;
  }
  const language=form.querySelector("[data-viva-language]")?.value || "en";
  const engine=new SpeechRecognition();
  engine.lang=language==="bn" ? "bn-BD" : "en-US";
  engine.continuous=true;
  engine.interimResults=true;
  engine.maxAlternatives=1;
  recognition=engine;
  activeVivaForm=form;
  form.dataset.transcriptSource="web_speech_api";
  const start=form.querySelector("[data-course-viva-start]");
  const stop=form.querySelector("[data-course-viva-stop]");
  const hangup=form.querySelector("[data-course-viva-hangup]");
  if(start) start.disabled=true;
  if(stop) stop.disabled=false;
  if(hangup) hangup.disabled=false;
  setStatus(form,language==="bn" ? "মাইক্রোফোন চালু। কথা বলুন; নীরবতা হলে ব্রাউজার নিজে থামাতে পারে।" :
    "Microphone requested. Speak now; the browser may stop capture after silence.");
  engine.onresult=event=>{
    let finalText="",interimText="";
    for(let i=0;i<event.results.length;i++){
      const result=event.results[i];
      if(result.isFinal) finalText+=result[0].transcript+" ";
      else interimText+=result[0].transcript+" ";
    }
    const field=form.querySelector("[data-viva-transcript]");
    if(field) field.value=(finalText+interimText).trim();
  };
  engine.onerror=event=>{
    const messages={
      "not-allowed":"Microphone permission was denied. Check browser permissions or type a transcript for an Assisted Demo.",
      "service-not-allowed":"The browser speech service is unavailable. You may type a transcript for an Assisted Demo.",
      "audio-capture":"No microphone was detected. Connect or enable a microphone.",
      "no-speech":"No speech was detected. Try again in a quieter place.",
      "network":"The browser speech recognition service could not connect.",
    };
    form.dataset.transcriptSource="manual";
    setStatus(form,messages[event.error] || ("Speech recognition error: "+event.error));
  };
  engine.onend=()=>{
    if(activeVivaForm===form){
      recognition=null;activeVivaForm=null;
      if(start) start.disabled=false;
      if(stop) stop.disabled=true;
      if(hangup) hangup.disabled=true;
      setStatus(form,"Speech capture ended. Review and edit the transcript, then confirm it before evaluation.");
    }
  };
  try { engine.start(); }
  catch(error) {
    form.dataset.transcriptSource="manual";
    stopRecognition("abort");
    setStatus(form,error.message || "Could not start microphone capture.");
  }
}

async function refresh() {
  if (typeof context.refresh === "function") await context.refresh();
}
function notify(message) {
  if (typeof context.notify === "function") context.notify(message);
}
function handleClick(event) {
  const node=event.target.closest("[data-course-quiz-start],[data-course-quiz-submit],[data-course-quiz-finalize],[data-course-viva-read],[data-course-viva-start],[data-course-viva-stop],[data-course-viva-hangup],[data-course-homework-complete]");
  if(!node || !boundRoot?.contains(node)) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  (async()=>{
    if(node.hasAttribute("data-course-quiz-start")){
      const result=checked(await client.rpc("asikon_course_quiz_start",{
        p_request:crypto.randomUUID(),p_quiz:node.dataset.quizId,
      }));
      notify("Assessment started. Your server deadline is " + safeDate(result.deadline_at) + ".");
      await refresh();return;
    }
    if(node.hasAttribute("data-course-quiz-submit")){
      const session=node.dataset.sessionId,question=node.dataset.questionId;
      const box=node.closest("[data-course-quiz-question]");
      const selected=box?.querySelector('input[type="radio"]:checked');
      if(!selected) throw new Error("Choose an option before submitting.");
      const answer=checked(await client.rpc("asikon_course_quiz_submit_answer",{
        p_session:session,p_question:question,p_answer:selected.value,
      }));
      notify(answer.is_correct ? "Correct answer saved." : "Incorrect answer saved. Review the explanation.");
      await refresh();return;
    }
    if(node.hasAttribute("data-course-quiz-finalize")){
      const result=checked(await client.rpc("asikon_course_quiz_finalize",{p_session:node.dataset.sessionId}));
      notify("Assessment saved: " + Number(result.score || 0) + "/" + Number(result.total_points_snapshot || 0) + ".");
      await refresh();return;
    }
    if(node.hasAttribute("data-course-viva-read")){
      const form=node.closest("[data-course-viva-form]");
      const prompt=form?.querySelector(".course-viva-prompt")?.textContent || "";
      if(!prompt) return;
      stopRecognition("abort");
      if("speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined"){
        window.speechSynthesis.cancel();
        const language=form.querySelector("[data-viva-language]")?.value || "en";
        const utterance=new SpeechSynthesisUtterance(prompt);
        utterance.lang=language==="bn" ? "bn-BD" : "en-US";
        utterance.onend=()=>setStatus(form,"Prompt playback finished. Start the microphone when you are ready.");
        window.speechSynthesis.speak(utterance);
        setStatus(form,"Reading the prompt aloud. Microphone capture is paused during playback.");
      } else {
        setStatus(form,"Text-to-speech is not supported in this browser.");
      }
      return;
    }
    if(node.hasAttribute("data-course-viva-start")){
      const form=node.closest("[data-course-viva-form]");
      if(form) startRecognition(form);
      return;
    }
    if(node.hasAttribute("data-course-viva-stop")){
      const form=node.closest("[data-course-viva-form]");
      stopRecognition("stop");
      if(form) setStatus(form,"Microphone paused. Review the transcript or resume capture.");
      return;
    }
    if(node.hasAttribute("data-course-viva-hangup")){
      const form=node.closest("[data-course-viva-form]");
      stopRecognition("abort");
      if("speechSynthesis" in window) window.speechSynthesis.cancel();
      if(form) setStatus(form,"Voice session ended. Review the transcript before submitting.");
      return;
    }
    if(node.hasAttribute("data-course-homework-complete")){
      checked(await client.rpc("asikon_course_complete_homework",{p_id:node.dataset.homeworkId}));
      notify("Homework completion saved.");
      await refresh();return;
    }
  })().catch(error=>notify(error?.message || "The learning action could not be completed."));
}
function handleChange(event) {
  const input=event.target;
  if(!input.matches("[data-course-quiz-draft]")) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  const status=input.closest(".course-mcq-question")?.querySelector("[data-quiz-save-status]");
  if(status) status.textContent="Saving…";
  client.rpc("asikon_course_quiz_save_draft",{
    p_session:input.dataset.sessionId,
    p_question:input.dataset.questionId,
    p_answer:input.value,
  }).then(result=>{
    checked(result);
    if(status) status.textContent="Draft saved";
    const submit=input.closest(".course-mcq-question")?.querySelector("[data-course-quiz-submit]");
    if(submit) submit.disabled=false;
  }).catch(error=>{
    if(status) status.textContent=error?.message || "Could not save";
    notify(error?.message || "Could not save the answer draft.");
  });
}
function handleSubmit(event) {
  const form=event.target.closest("[data-course-viva-form]");
  if(!form) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  (async()=>{
    const transcript=form.querySelector("[data-viva-transcript]")?.value.trim() || "";
    const confirmed=form.querySelector('[name="transcript_confirmed"]')?.checked === true;
    if(!transcript) throw new Error("Record or type an answer before evaluation.");
    if(!confirmed) throw new Error("Review and confirm the transcript before evaluation.");
    const language=form.querySelector("[data-viva-language]")?.value || "en";
    const confidenceValue=form.querySelector('[name="confidence"]')?.value || "";
    const result=checked(await client.rpc("asikon_course_viva_submit",{
      p_request:crypto.randomUUID(),
      p_course:form.dataset.courseId,
      p_topic:form.dataset.topicId,
      p_prompt:form.dataset.promptId,
      p_transcript:transcript,
      p_language:language,
      p_transcript_source:form.dataset.transcriptSource || "manual",
      p_transcript_confirmed:confirmed,
      p_confidence:confidenceValue ? Number(confidenceValue) : null,
    }));
    const outcome=result?.attempt?.outcome || "saved";
    const homework=result?.homework;
    notify("Oral result: "+outcome+". "+(homework ? "Next-day homework saved for "+homework.due_date+"." : "Result saved."));
    await refresh();
  })().catch(error=>notify(error?.message || "The oral assessment could not be saved."));
}

export function bindCourseLearning(root, options={}) {
  context=options;
  if(!root || boundRoot===root) return;
  boundRoot=root;
  root.addEventListener("click",handleClick);
  root.addEventListener("change",handleChange);
  root.addEventListener("submit",handleSubmit);
}

export function syncCourseLearningTimers(root) {
  if(quizTimer) clearInterval(quizTimer);
  quizTimer=null;
  const update=()=>{
    const clocks=root.querySelectorAll("[data-course-quiz-countdown]");
    clocks.forEach(clock=>{
      const deadline=Date.parse(clock.dataset.deadline || "");
      const seconds=Math.max(0,Math.ceil((deadline-Date.now())/1000));
      const minutes=String(Math.floor(seconds/60)).padStart(2,"0");
      const remainder=String(seconds%60).padStart(2,"0");
      clock.textContent=minutes+":"+remainder;
      if(seconds===0){
        clock.classList.add("expired");
        const runner=clock.closest(".course-quiz-runner");
        const finish=runner?.querySelector("[data-course-quiz-finalize]");
        if(finish) finish.disabled=false;
        runner?.querySelectorAll("[data-course-quiz-submit], [data-course-quiz-draft]").forEach(control=>control.disabled=true);
      }
    });
  };
  update();
  if(root.querySelector("[data-course-quiz-countdown]")) quizTimer=setInterval(update,1000);
}
