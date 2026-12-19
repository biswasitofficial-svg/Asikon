function localized(rows, key, id, locale, field, fallback = "") {
  const preferred = (rows || []).find((row) => row[key] === id && row.locale === locale);
  const english = (rows || []).find((row) => row[key] === id && row.locale === "en");
  const any = (rows || []).find((row) => row[key] === id);
  return preferred?.[field] || english?.[field] || any?.[field] || fallback;
}
function titleFromSlug(slug = "") {
  return String(slug).split("-").filter(Boolean).map((part) => part[0]?.toUpperCase() + part.slice(1)).join(" ");
}
function courseTitle(data, course, locale) {
  return localized(data.course_localizations, "course_id", course.id, locale, "title", titleFromSlug(course.slug));
}
function orderedModules(data, course) {
  return (data.course_modules || []).filter((item) => item.course_id === course.id).sort((a, b) => a.sort_order - b.sort_order);
}
export function getCourseDiagnosticQuestions(data, course, locale = "en") {
  const questions = [];
  for (const module of orderedModules(data, course)) {
    const moduleTitle = localized(data.course_module_localizations, "module_id", module.id, locale, "title", titleFromSlug(module.slug));
    const topics = (data.course_topics || []).filter((item) => item.module_id === module.id).sort((a, b) => a.sort_order - b.sort_order);
    for (const topic of topics) {
      const topicTitle = localized(data.course_topic_localizations, "topic_id", topic.id, locale, "title", titleFromSlug(topic.slug));
      questions.push({ id: topic.id, topicId: topic.id, moduleId: module.id, moduleTitle, topicTitle,
        prompt: locale === "bn" ? "আপনি “" + topicTitle + "” বিষয়ে কতটা স্বচ্ছন্দ?" : "How comfortable are you with “" + topicTitle + "”?" });
      if (questions.length === 5) return questions;
    }
    if (!topics.length) {
      questions.push({ id: module.id, topicId: "", moduleId: module.id, moduleTitle, topicTitle: moduleTitle,
        prompt: locale === "bn" ? "আপনি “" + moduleTitle + "” বিষয়ে কতটা জানেন?" : "How familiar are you with “" + moduleTitle + "”?" });
      if (questions.length === 5) return questions;
    }
  }
  return questions;
}
const OPTIONS = {
  en: ["I can explain and apply it", "I understand the basics", "I have heard of it", "I am completely new to it"],
  bn: ["আমি ব্যাখ্যা করতে ও প্রয়োগ করতে পারি", "আমি মৌলিক বিষয়গুলো বুঝি", "আমি বিষয়টি সম্পর্কে শুনেছি", "আমি একেবারেই নতুন"],
};
function confidenceLabel(score, locale) {
  if (score === 0) return locale === "bn" ? "আগে শিখুন" : "Learn first";
  if (score === 1) return locale === "bn" ? "ভিত্তি মজবুত করুন" : "Strengthen foundations";
  if (score === 2) return locale === "bn" ? "অনুশীলন করুন" : "Practice and review";
  return locale === "bn" ? "এগিয়ে যেতে প্রস্তুত" : "Ready to move ahead";
}
function roadmapMarkup(data, course, locale, escape, assessment) {
  const modules = orderedModules(data, course);
  const questions = getCourseDiagnosticQuestions(data, course, locale);
  const answers = assessment.answers || {};
  const scored = questions.filter((question, index) => Number.isInteger(answers[index]));
  const needsWork = scored.filter((question) => answers[questions.indexOf(question)] <= 1).length;
  const moduleMarkup = modules.map((module, index) => {
    const moduleTitle = localized(data.course_module_localizations, "module_id", module.id, locale, "title", titleFromSlug(module.slug));
    const topics = (data.course_topics || []).filter((item) => item.module_id === module.id).sort((a, b) => a.sort_order - b.sort_order);
    const topicRows = topics.map((topic) => {
      const topicTitle = localized(data.course_topic_localizations, "topic_id", topic.id, locale, "title", titleFromSlug(topic.slug));
      const questionIndex = questions.findIndex((question) => question.topicId === topic.id);
      const score = questionIndex >= 0 ? answers[questionIndex] : null;
      const status = score == null ? (locale === "bn" ? "কোর্সের ধারাবাহিকতা অনুসরণ করুন" : "Follow course sequence") : confidenceLabel(score, locale);
      const tone = score == null ? "neutral" : score <= 1 ? "focus" : score === 2 ? "review" : "ready";
      return '<li class="course-roadmap-topic" data-readiness="' + tone + '"><span class="course-roadmap-topic-dot" aria-hidden="true"></span><span><strong>' + escape(topicTitle) + '</strong><small>' + escape(status) + '</small></span></li>';
    }).join("");
    const moduleScores = questions.map((question, qIndex) => question.moduleId === module.id && Number.isInteger(answers[qIndex]) ? answers[qIndex] : null).filter((score) => score != null);
    const average = moduleScores.length ? moduleScores.reduce((sum, score) => sum + score, 0) / moduleScores.length : null;
    const moduleStatus = average == null ? (locale === "bn" ? "ধারাবাহিকভাবে শিখুন" : "Continue in sequence")
      : average <= 1 ? (locale === "bn" ? "এখান থেকে শুরু করুন" : "Start here")
      : average < 2.5 ? (locale === "bn" ? "রিভিশন ও অনুশীলন" : "Review and practice")
      : (locale === "bn" ? "এগিয়ে যান" : "Ready to progress");
    const description = localized(data.course_module_localizations, "module_id", module.id, locale, "description", "");
    const readiness = average == null ? "neutral" : average <= 1 ? "focus" : average < 2.5 ? "review" : "ready";
    return '<li class="course-roadmap-stage"><div class="course-roadmap-stage-marker">' + (index + 1) + '</div><div class="course-roadmap-stage-card"><div class="course-roadmap-stage-head"><div><small>' + (locale === "bn" ? "মডিউল" : "MODULE") + ' ' + (index + 1) + '</small><h3>' + escape(moduleTitle) + '</h3></div><span data-readiness="' + readiness + '">' + escape(moduleStatus) + '</span></div>' + (description ? '<p>' + escape(description) + '</p>' : '') + (topicRows ? '<ul>' + topicRows + '</ul>' : '<p class="course-roadmap-empty">' + (locale === "bn" ? "এই মডিউলের টপিকগুলো কোর্সের ধারাবাহিকতায় সম্পন্ন করুন।" : "Complete this module’s topics in course order.") + '</p>') + '</div></li>';
  }).join("");
  const title = courseTitle(data, course, locale);
  return '<section class="course-roadmap-result" aria-live="polite"><div class="course-roadmap-result-hero"><span class="course-roadmap-eyebrow">' + (locale === "bn" ? "আপনার ব্যক্তিগত শেখার পরিকল্পনা" : "YOUR PERSONAL LEARNING PLAN") + '</span><h2>' + (locale === "bn" ? "আপনার শেখার রোডম্যাপ প্রস্তুত" : "Your learning roadmap is ready") + '</h2><p>' + (locale === "bn" ? "আপনার উত্তর অনুযায়ী " : "Built around your answers for ") + escape(title) + '.</p><div class="course-roadmap-stats"><span><strong>' + modules.length + '</strong><small>' + (locale === "bn" ? "টি মডিউল" : "modules") + '</small></span><span><strong>' + scored.length + '</strong><small>' + (locale === "bn" ? "টি উত্তর বিশ্লেষণ" : "answers analyzed") + '</small></span><span><strong>' + needsWork + '</strong><small>' + (locale === "bn" ? "টি বিষয়ে বেশি মনোযোগ" : "focus areas") + '</small></span></div></div><div class="course-roadmap-intro"><strong>' + (locale === "bn" ? "এই রোডম্যাপ কীভাবে সাজানো হয়েছে" : "How your roadmap is organized") + '</strong><p>' + (locale === "bn" ? "যেসব বিষয়ে আপনি নতুন বা কম স্বচ্ছন্দ, সেগুলো আগে রাখা হয়েছে। পরিচিত বিষয়গুলোতে দ্রুত রিভিশন করে পরের ধাপে যেতে পারবেন।" : "Topics you are new to come first. Familiar topics receive a lighter review so you can move forward without repeating everything.") + '</p></div><ol class="course-roadmap-timeline">' + (moduleMarkup || '<li class="course-roadmap-stage"><div class="course-roadmap-stage-card"><p>' + (locale === "bn" ? "কোর্সের মডিউল প্রকাশিত হলে রোডম্যাপ এখানে দেখা যাবে।" : "The roadmap will appear here when course modules are published.") + '</p></div></li>') + '</ol><div class="course-roadmap-enroll"><span class="course-roadmap-eyebrow">' + (locale === "bn" ? "আপনার পরবর্তী ধাপ" : "YOUR NEXT STEP") + '</span><h3>' + (locale === "bn" ? "শেখা শুরু করতে প্রস্তুত?" : "Ready to begin learning?") + '</h3><p>' + (locale === "bn" ? "আপনার ব্যক্তিগত রোডম্যাপ তৈরি। পরবর্তী ধাপে কোর্সে ভর্তি চালু হবে।" : "Your personal roadmap is ready. Course enrollment is the next step.") + '</p><button type="button" class="primary course-roadmap-enroll-button" disabled aria-disabled="true">' + (locale === "bn" ? "এখনই এনরোল করুন" : "Enroll Now") + '</button><small>' + (locale === "bn" ? "এনরোলমেন্ট অ্যাকশন পরবর্তী ধাপে সংযুক্ত করা হবে।" : "Enrollment activation will be connected in the next step.") + '</small></div><button type="button" class="course-roadmap-return" data-action="course-roadmap-back">← ' + (locale === "bn" ? "কোর্স ওভারভিউতে ফিরে যান" : "Back to course overview") + '</button></section>';
}
export function renderCourseOnboarding(data, course, locale, escape, assessment = {}) {
  const stage = assessment.courseId === course.id ? (assessment.stage || "overview") : "overview";
  const questions = getCourseDiagnosticQuestions(data, course, locale);
  const title = courseTitle(data, course, locale);
  if (stage === "overview") {
    if (course.status !== "published" || !questions.length) {
      return '<section class="course-roadmap-invite course-roadmap-invite-muted"><div class="course-roadmap-invite-icon" aria-hidden="true">◎</div><div><span class="course-roadmap-eyebrow">' + (locale === "bn" ? "ব্যক্তিগত শেখার পরিকল্পনা" : "PERSONAL LEARNING ROADMAP") + '</span><h3>' + (locale === "bn" ? "আপনার রোডম্যাপ তৈরি হচ্ছে" : "Your learning roadmap is being prepared") + '</h3><p>' + (locale === "bn" ? "কোর্সের প্রকাশিত টপিক ও লেসন যুক্ত হলে আপনার জ্ঞান যাচাই করে ব্যক্তিগত রোডম্যাপ তৈরি করা যাবে।" : "A personalized roadmap will be available when the course’s published topics and lessons are ready.") + '</p></div></section>';
    }
    return '<section class="course-roadmap-invite"><div class="course-roadmap-invite-icon" aria-hidden="true">✦</div><div class="course-roadmap-invite-copy"><span class="course-roadmap-eyebrow">' + (locale === "bn" ? "আপনার শেখার যাত্রা" : "YOUR LEARNING JOURNEY") + '</span><h3>' + (locale === "bn" ? "আপনার জন্য একটি ব্যক্তিগত রোডম্যাপ তৈরি করুন" : "Build a learning roadmap just for you") + '</h3><p>' + (locale === "bn" ? "কোর্সে কী কী শিখবেন তা দেখুন, কয়েকটি ছোট প্রশ্নের উত্তর দিন, তারপর আপনার জন্য সাজানো ধাপে ধাপে শেখার পরিকল্পনা পান।" : "Explore the curriculum, answer a few quick questions and get a step-by-step plan shaped around what you already know.") + '</p><div class="course-roadmap-invite-meta"><span>✓ ' + (locale === "bn" ? "সর্বোচ্চ ৫টি প্রশ্ন" : "Up to 5 questions") + '</span><span>✓ ' + (locale === "bn" ? "নিজের গতিতে শেখা" : "Your own learning pace") + '</span></div><button type="button" class="primary course-roadmap-start" data-action="start-course-assessment">' + (locale === "bn" ? "আমার রোডম্যাপ তৈরি করুন" : "Build My Roadmap") + ' <span aria-hidden="true">→</span></button></div></section>';
  }
  if (stage === "intro") {
    return '<div class="course-diagnostic-overlay"><section class="course-diagnostic-dialog" role="dialog" aria-modal="true" aria-labelledby="course-diagnostic-title"><span class="course-roadmap-eyebrow">' + (locale === "bn" ? "ব্যক্তিগত শেখার পরিকল্পনা" : "PERSONALIZED LEARNING") + '</span><div class="course-diagnostic-icon" aria-hidden="true">✦</div><h2 id="course-diagnostic-title">' + (locale === "bn" ? "এই কোর্স সম্পর্কে আপনি কতটুকু জানেন?" : "How much do you already know?") + '</h2><p>' + (locale === "bn" ? "আপনার বর্তমান ধারণা বুঝতে আমরা কয়েকটি ছোট প্রশ্ন করব। এটি কোনো পরীক্ষা নয়—আপনার শেখার পথ ঠিক করার জন্য।" : "We will ask a few quick questions to understand your current knowledge. This is not an exam; it helps us shape your learning path.") + '</p><div class="course-diagnostic-facts"><span>◷ ' + (locale === "bn" ? "১–২ মিনিট" : "1–2 minutes") + '</span><span>◎ ' + questions.length + (locale === "bn" ? "টি প্রশ্ন" : " questions") + '</span></div><div class="course-diagnostic-actions"><button type="button" class="course-secondary-button" data-action="course-roadmap-back">' + (locale === "bn" ? "পরে করব" : "Not now") + '</button><button type="button" class="primary" data-action="begin-course-assessment">' + (locale === "bn" ? "শুরু করুন" : "Start assessment") + ' →</button></div></section></div>';
  }
  if (stage === "questions") {
    const index = Math.max(0, Math.min(questions.length - 1, Number(assessment.questionIndex || 0)));
    const question = questions[index];
    const selected = assessment.answers?.[index];
    const options = OPTIONS[locale === "bn" ? "bn" : "en"];
    return '<section class="course-diagnostic-flow"><div class="course-diagnostic-top"><button type="button" class="course-secondary-button" data-action="course-assessment-back">← ' + (locale === "bn" ? "পেছনে" : "Back") + '</button><span>' + (locale === "bn" ? "জ্ঞান যাচাই" : "KNOWLEDGE CHECK") + '</span><strong>' + (index + 1) + ' / ' + questions.length + '</strong></div><div class="course-diagnostic-progress" role="progressbar" aria-valuemin="0" aria-valuemax="' + questions.length + '" aria-valuenow="' + (index + 1) + '"><i style="width:' + (((index + 1) / questions.length) * 100) + '%"></i></div><div class="course-diagnostic-question"><span class="course-roadmap-eyebrow">' + escape(question.moduleTitle) + '</span><h2>' + escape(question.prompt) + '</h2><p>' + (locale === "bn" ? "যে উত্তরটি আপনার বর্তমান জ্ঞানের সঙ্গে সবচেয়ে বেশি মেলে সেটি বেছে নিন।" : "Choose the statement that best matches your current understanding.") + '</p></div><div class="course-diagnostic-options">' + options.map((option, value) => '<button type="button" class="course-diagnostic-option ' + (selected === value ? "selected" : "") + '" data-action="course-assessment-answer" data-index="' + index + '" data-value="' + value + '" aria-pressed="' + (selected === value) + '"><span class="course-diagnostic-option-index">' + String.fromCharCode(65 + value) + '</span><span>' + escape(option) + '</span><span class="course-diagnostic-option-check" aria-hidden="true">' + (selected === value ? "✓" : "") + '</span></button>').join("") + '</div><div class="course-diagnostic-footer"><span>' + (locale === "bn" ? "আপনার উত্তর রোডম্যাপ সাজাতে সাহায্য করবে।" : "Your answers help personalize the learning sequence.") + '</span><button type="button" class="primary" data-action="course-assessment-next" ' + (selected == null ? "disabled" : "") + '>' + (index === questions.length - 1 ? (locale === "bn" ? "রোডম্যাপ তৈরি করুন" : "Generate roadmap") : (locale === "bn" ? "পরবর্তী প্রশ্ন" : "Next question")) + ' →</button></div></section>';
  }
  if (stage === "generating") {
    return '<section class="course-roadmap-loading" role="status" aria-live="polite"><div class="course-roadmap-loader"><span></span><span></span><span></span><span></span></div><span class="course-roadmap-eyebrow">ASIKON PERSONAL LEARNING ENGINE</span><h2>' + (locale === "bn" ? "আপনার শেখার রোডম্যাপ তৈরি করা হচ্ছে" : "Building your learning roadmap") + '</h2><p>' + (locale === "bn" ? "আপনার উত্তর বিশ্লেষণ করে কোন বিষয় আগে পড়বেন এবং কোথায় অনুশীলন প্রয়োজন তা সাজানো হচ্ছে।" : "We are organizing your next steps based on your answers and the topics that need more practice.") + '</p><div class="course-roadmap-loading-steps"><span>✓ ' + (locale === "bn" ? "আপনার উত্তর বিশ্লেষণ" : "Analyzing your answers") + '</span><span>✓ ' + (locale === "bn" ? "শেখার ঘাটতি শনাক্ত" : "Identifying learning gaps") + '</span><span class="is-active">◌ ' + (locale === "bn" ? "ব্যক্তিগত ধাপ সাজানো" : "Arranging your learning steps") + '</span></div></section>';
  }
  if (stage === "roadmap") return roadmapMarkup(data, course, locale, escape, assessment);
  return '<section class="course-roadmap-invite"><h3>' + escape(title) + '</h3></section>';
}
