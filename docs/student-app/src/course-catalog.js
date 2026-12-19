const FALLBACK_CATEGORIES = [
  { id: "programming", slug: "programming", en: "Programming", bn: "প্রোগ্রামিং", descriptionEn: "Build strong programming fundamentals and problem-solving skills.", descriptionBn: "প্রোগ্রামিংয়ের ভিত্তি ও সমস্যা সমাধানের দক্ষতা তৈরি করুন." },
  { id: "web-development", slug: "web-development", en: "Web Development", bn: "ওয়েব ডেভেলপমেন্ট", descriptionEn: "Design and build modern websites, APIs and full-stack products.", descriptionBn: "আধুনিক ওয়েবসাইট, API এবং ফুল-স্ট্যাক পণ্য তৈরি করুন." },
  { id: "mobile-development", slug: "mobile-development", en: "Mobile Development", bn: "মোবাইল অ্যাপ ডেভেলপমেন্ট", descriptionEn: "Create Android, iOS and cross-platform mobile applications.", descriptionBn: "Android, iOS এবং ক্রস-প্ল্যাটফর্ম মোবাইল অ্যাপ তৈরি করুন." },
  { id: "ai-machine-learning", slug: "ai-machine-learning", en: "AI & Machine Learning", bn: "এআই ও মেশিন লার্নিং", descriptionEn: "Learn machine learning, deep learning, generative AI and intelligent agents.", descriptionBn: "মেশিন লার্নিং, ডিপ লার্নিং, জেনারেটিভ এআই ও ইন্টেলিজেন্ট এজেন্ট শিখুন." },
  { id: "data-science-analytics", slug: "data-science-analytics", en: "Data Science & Analytics", bn: "ডেটা সায়েন্স ও অ্যানালিটিক্স", descriptionEn: "Turn data into insights with statistics, analytics and engineering.", descriptionBn: "পরিসংখ্যান, অ্যানালিটিক্স ও ইঞ্জিনিয়ারিং দিয়ে ডেটা থেকে ধারণা বের করুন." },
  { id: "cybersecurity", slug: "cybersecurity", en: "Cybersecurity", bn: "সাইবার সিকিউরিটি", descriptionEn: "Understand defensive security, testing and digital forensics.", descriptionBn: "ডিফেন্সিভ সিকিউরিটি, টেস্টিং ও ডিজিটাল ফরেনসিকস শিখুন." },
  { id: "database", slug: "database", en: "Database", bn: "ডেটাবেজ", descriptionEn: "Design, query, secure and optimize modern databases.", descriptionBn: "আধুনিক ডেটাবেজ ডিজাইন, কুয়েরি, সুরক্ষা ও অপটিমাইজ করুন." },
  { id: "networking-cloud", slug: "networking-cloud", en: "Networking & Cloud", bn: "নেটওয়ার্কিং ও ক্লাউড", descriptionEn: "Learn networks, servers, cloud platforms and serverless systems.", descriptionBn: "নেটওয়ার্ক, সার্ভার, ক্লাউড প্ল্যাটফর্ম ও সার্ভারলেস সিস্টেম শিখুন." },
  { id: "devops-software-engineering", slug: "devops-software-engineering", en: "DevOps & Software Engineering", bn: "ডেভঅপস ও সফটওয়্যার ইঞ্জিনিয়ারিং", descriptionEn: "Build reliable software with Git, testing, CI/CD and architecture.", descriptionBn: "Git, টেস্টিং, CI/CD ও আর্কিটেকচারের মাধ্যমে নির্ভরযোগ্য সফটওয়্যার তৈরি করুন." },
  { id: "academic-computer-science", slug: "academic-computer-science", en: "Academic Computer Science", bn: "একাডেমিক কম্পিউটার সায়েন্স", descriptionEn: "Explore the mathematics and core theory behind computing.", descriptionBn: "কম্পিউটিংয়ের গণিত ও মৌলিক তত্ত্ব শিখুন." },
  { id: "ui-ux-game-development", slug: "ui-ux-game-development", en: "UI/UX & Game Development", bn: "UI/UX ও গেম ডেভেলপমেন্ট", descriptionEn: "Design useful interfaces and build 2D or 3D games.", descriptionBn: "কার্যকর ইন্টারফেস ডিজাইন এবং 2D বা 3D গেম তৈরি করুন." },
  { id: "emerging-technology", slug: "emerging-technology", en: "Emerging Technology", bn: "উদীয়মান প্রযুক্তি", descriptionEn: "Explore blockchain, IoT, embedded systems and new computing fields.", descriptionBn: "ব্লকচেইন, IoT, এমবেডেড সিস্টেম ও নতুন কম্পিউটিং প্রযুক্তি জানুন." },
];

function localized(rows, key, id, locale, field, fallback = "") {
  const preferred = (rows || []).find((row) => row[key] === id && row.locale === locale);
  const alternate = (rows || []).find((row) => row[key] === id && row.locale === "en");
  const any = (rows || []).find((row) => row[key] === id);
  return preferred?.[field] || alternate?.[field] || any?.[field] || fallback;
}

function titleFromSlug(slug = "") {
  return String(slug).split("-").filter(Boolean).map((part) => part[0]?.toUpperCase() + part.slice(1)).join(" ");
}

function duration(minutes, locale) {
  const value = Number(minutes) || 0;
  if (!value) return locale === "bn" ? "সময় নির্ধারিত হয়নি" : "Duration to be announced";
  if (value < 60) return locale === "bn" ? value + " মিনিট" : value + " min";
  const hours = value / 60;
  if (hours < 24) return locale === "bn" ? (Number.isInteger(hours) ? hours : hours.toFixed(1)) + " ঘণ্টা" : (Number.isInteger(hours) ? hours : hours.toFixed(1)) + " hr";
  const days = hours / 24;
  return locale === "bn" ? (Number.isInteger(days) ? days : days.toFixed(1)) + " দিন" : (Number.isInteger(days) ? days : days.toFixed(1)) + " days";
}

function levelLabel(level, locale) {
  const labels = {
    beginner: ["Beginner", "শুরুর স্তর"],
    foundational: ["Foundational", "ভিত্তিমূলক"],
    intermediate: ["Intermediate", "মধ্যবর্তী"],
    advanced: ["Advanced", "উন্নত"],
    all: ["All levels", "সব স্তর"],
  };
  return (labels[level] || labels.beginner)[locale === "bn" ? 1 : 0];
}

function languageLabel(language, locale) {
  const labels = {
    en: ["English", "ইংরেজি"],
    bn: ["বাংলা", "বাংলা"],
    both: ["বাংলা ও English", "বাংলা ও English"],
    multilingual: ["Multilingual", "একাধিক ভাষা"],
    unknown: ["Language not specified", "ভাষা উল্লেখ নেই"],
  };
  return (labels[language] || labels.both)[locale === "bn" ? 1 : 0];
}

function statusAriaLabel(course, locale) {
  if (course.status === "planned") return locale === "bn"
    ? "শিগগির আসছে; ভর্তি এখনো চালু হয়নি"
    : "Coming soon; enrollment is not open";
  return "";
}

function priceLabel(course, locale) {
  if (course.status === "planned") return locale === "bn" ? "শিগগির আসছে" : "Coming soon";
  const amount = course.offer_active && course.offer_price_paisa != null
    ? Number(course.offer_price_paisa)
    : Number(course.regular_price_paisa || 0);
  if (!amount) return locale === "bn" ? "ফ্রি" : "Free";
  return "৳" + (amount / 100).toLocaleString(locale === "bn" ? "bn-BD" : "en-BD", { maximumFractionDigits: 0 });
}

function categoryList(data, locale) {
  const rows = data.course_categories || [];
  if (!rows.length) return FALLBACK_CATEGORIES.map((item) => ({
    id: item.id,
    slug: item.slug,
    title: locale === "bn" ? item.bn : item.en,
    description: locale === "bn" ? item.descriptionBn : item.descriptionEn,
    fallback: true,
  }));
  return rows.map((item) => ({
    id: item.id,
    slug: item.slug,
    title: localized(data.course_category_localizations, "category_id", item.id, locale, "title", titleFromSlug(item.slug)),
    description: localized(data.course_category_localizations, "category_id", item.id, locale, "description", ""),
    fallback: false,
  }));
}

function courseTitle(data, course, locale) {
  return localized(data.course_localizations, "course_id", course.id, locale, "title", titleFromSlug(course.slug));
}

function courseSummary(data, course, locale) {
  return localized(data.course_localizations, "course_id", course.id, locale, "summary", "");
}

function safeCourseCover(course) {
  const url = String(course.cover_image_url || "").trim();
  return /^https?:\/\//i.test(url) ? url : "";
}

function moneyLabel(paisa, locale) {
  return "৳" + (Number(paisa || 0) / 100).toLocaleString(locale === "bn" ? "bn-BD" : "en-BD", { maximumFractionDigits: 0 });
}

function currentPricePaisa(course) {
  return course.offer_active && course.offer_price_paisa != null
    ? Number(course.offer_price_paisa)
    : Number(course.regular_price_paisa || 0);
}

function coursePriceMarkup(course, locale) {
  if (course.status === "planned") {
    return '<span class="course-price-coming">' + (locale === "bn" ? "মূল্য শিগগির জানানো হবে" : "Pricing announced soon") + '</span>';
  }
  const current = currentPricePaisa(course);
  const regular = Number(course.regular_price_paisa || 0);
  const discounted = course.offer_active && course.offer_price_paisa != null && current < regular;
  return '<div class="course-price-row"><strong>' + (current === 0 ? (locale === "bn" ? "ফ্রি" : "Free") : moneyLabel(current, locale)) + '</strong>' +
    (discounted ? '<del>' + moneyLabel(regular, locale) + '</del>' : '') + '</div>';
}

function courseRatingMarkup(course, locale) {
  const count = Number(course.rating_count || 0);
  const average = Number(course.rating_average || 0);
  if (!count) {
    return '<div class="course-rating" aria-label="' + (locale === "bn" ? "এখনো কোনো রেটিং নেই" : "No ratings yet") + '"><span class="course-rating-star" aria-hidden="true">★</span><strong>—</strong></div>';
  }
  return '<div class="course-rating" aria-label="' + average.toFixed(1) + ' out of 5"><span class="course-rating-star" aria-hidden="true">★</span><strong>' + average.toFixed(1) + '</strong></div>';
}

function courseCoverMarkup(course, data, locale, escape) {
  const title = courseTitle(data, course, locale);
  const category = categoryList(data, locale).find((item) => item.id === course.category_id);
  const image = safeCourseCover(course);
  return '<div class="course-cover">' +
    (image
      ? '<img src="' + escape(image) + '" alt="' + escape(title + " course cover") + '" loading="lazy" referrerpolicy="no-referrer">'
      : '<div class="course-cover-art" data-course-art="' + escape(course.category_id || "general") + '"><span>' + escape((category?.title || title).slice(0, 2).toUpperCase()) + '</span><i></i><b></b></div>') +
    '<span class="course-cover-level">' + escape(levelLabel(course.level, locale)) + '</span>' +
    (course.status === "planned" ? '<span class="course-cover-status">' + (locale === "bn" ? "শিগগির আসছে" : "Coming soon") + '</span>' : '') +
    '</div>';
}

function renderCourseCard(course, data, locale, escape, searchable, hidden) {
  const title = courseTitle(data, course, locale);
  return '<article class="course-catalog-card" data-catalog-search="' + escape(searchable) + '"' + (hidden ? " hidden" : "") + ">" +
    courseCoverMarkup(course, data, locale, escape) +
    '<div class="course-card-body course-card-body-minimal">' +
      '<h3 title="' + escape(title) + '">' + escape(title) + '</h3>' +
      '<p class="compact-course-meta">' + escape(levelLabel(course.level,locale)) + ' · ' +
      escape(languageLabel(course.language_mode,locale)) + (course.status==="planned" ? (locale==="bn" ? ' · শিগগিরই' : ' · Coming soon') : '') + '</p>' +
      '<div class="course-card-social-proof">' + courseRatingMarkup(course, locale) + '</div>' +
      '<button type="button" class="course-open-button" data-action="catalog-course" data-id="' + escape(course.id) + '" aria-label="' + escape((locale === "bn" ? "বিস্তারিত: " : "View details: ") + title) + '">' + (locale === "bn" ? "বিস্তারিত" : "View details") + ' <span aria-hidden="true">→</span></button>' +
    '</div></article>';
}




function renderCourseDetail(course, data, locale, escape, category, isEnrolled = false, context = "catalog", enrollment = null) {
  const title = courseTitle(data, course, locale);
  const localization = (data.course_localizations || []).find((row) => row.course_id === course.id && row.locale === locale)
    || (data.course_localizations || []).find((row) => row.course_id === course.id);
  const modules = (data.course_modules || []).filter((item) => item.course_id === course.id).sort((a, b) => a.sort_order - b.sort_order);
  const outcomes = Array.isArray(localization?.learning_outcomes) ? localization.learning_outcomes : [];
  const prerequisites = Array.isArray(localization?.prerequisites) ? localization.prerequisites : [];
  const sharedResources = context === "library" ? (data.learning_resources || []).filter(
    item => item.course_id === course.id && !item.topic_id && !item.lesson_id && item.status === "published"
  ) : [];
  const moduleMarkup = modules.map((module, index) => {
    const moduleTitle = localized(data.course_module_localizations, "module_id", module.id, locale, "title", titleFromSlug(module.slug));
    const moduleDescription = localized(data.course_module_localizations, "module_id", module.id, locale, "description", "");
    const topics = (data.course_topics || []).filter((item) => item.module_id === module.id).sort((a, b) => a.sort_order - b.sort_order);
    const topicMarkup = topics.map((topic) => {
      const topicTitle = localized(data.course_topic_localizations, "topic_id", topic.id, locale, "title", titleFromSlug(topic.slug));
      const topicDescription = localized(data.course_topic_localizations, "topic_id", topic.id, locale, "description", "");
      const lessons = (data.course_lessons || []).filter((item) => item.topic_id === topic.id).sort((a, b) => a.sort_order - b.sort_order);
      const lessonMarkup = lessons.map((lesson) => {
        const lessonTitle = localized(data.course_lesson_localizations, "lesson_id", lesson.id, locale, "title", titleFromSlug(lesson.slug));
        const instructions = localized(data.course_lesson_localizations, "lesson_id", lesson.id, locale, "instructions", "");
        const resources = (data.learning_resources || []).filter((item) => item.lesson_id === lesson.id && item.status === "published");
        const resourceMarkup = resources.map((resource) => renderResource(resource, data, locale, escape)).join("");
        return '<div class="course-lesson-row"><span class="course-lesson-type">' + escape(lesson.lesson_type) + '</span><strong>' + escape(lessonTitle) + '</strong>' + (instructions ? '<p>' + escape(instructions) + '</p>' : '') + resourceMarkup + '</div>';
      }).join("");
      const topicResources = (data.learning_resources || []).filter((item) => item.topic_id === topic.id && !item.lesson_id && item.status === "published");
      return '<div class="course-topic-block"><div class="course-topic-title"><strong>' + escape(topicTitle) + '</strong>' + (topic.is_required ? '<span>' + (locale === "bn" ? "আবশ্যিক" : "Required") + '</span>' : '') + '</div>' +
        (topicDescription ? '<p>' + escape(topicDescription) + '</p>' : '') + lessonMarkup + topicResources.map((resource) => renderResource(resource, data, locale, escape)).join("") + '</div>';
    }).join("");
    return '<details class="course-module" ' + (index === 0 ? "open" : "") + '><summary><span class="course-module-index">' + (index + 1) + '</span><span><strong>' + escape(moduleTitle) + '</strong><small>' + topics.length + (locale === "bn" ? "টি টপিক" : " topics") + '</small></span><span class="course-module-chevron">⌄</span></summary>' +
      (moduleDescription ? '<p class="course-module-description">' + escape(moduleDescription) + '</p>' : '') + (topicMarkup || '<p class="course-empty-note">' + (locale === "bn" ? "টপিক যোগ করা হয়নি।" : "Topics are being prepared.") + '</p>') + '</details>';
  }).join("");
  const plannedNotice = course.status === "planned"
    ? '<div class="course-empty-note">' + (locale === "bn"
      ? "এই কোর্সটি পরিকল্পনাধীন। কারিকুলাম ও শেখার রিসোর্স প্রস্তুত হলে প্রকাশ করা হবে; এখনো এনরোলমেন্ট চালু হয়নি।"
      : "This course is planned. Its curriculum and learning resources will be added after review; enrollment is not open yet.") + '</div>'
    : "";
  const current = currentPricePaisa(course);
  const paidNotice = course.status === "published" && !isEnrolled && current > 0
    ? '<div class="course-payment-note">' + (locale === "bn" ? "পেমেন্ট ব্যবস্থা যুক্ত হলে পেইড কোর্সে ভর্তি চালু হবে।" : "Secure checkout will be enabled before paid-course enrollment opens.") + '</div>'
    : "";
  const primaryAction = isEnrolled
    ? (context === "library"
      ? '<span class="course-enrolled-pill">' + (locale === "bn" ? "আপনার লাইব্রেরিতে আছে" : "In your Library") + '</span>'
      : '<button type="button" class="primary course-detail-cta" data-action="open-library-course" data-id="' + escape(course.id) + '">' + (locale === "bn" ? "লাইব্রেরিতে খুলুন" : "Open in Library") + '</button>')
    : course.status === "published" && current === 0
      ? '<button type="button" class="primary course-detail-cta" data-action="enroll-course" data-id="' + escape(course.id) + '">' + (locale === "bn" ? "এখনই এনরোল করুন" : "Enroll Now") + '</button>'
      : course.status === "published"
        ? '<button type="button" class="course-detail-cta disabled" disabled>' + (locale === "bn" ? "পেমেন্ট শিগগির চালু হবে" : "Checkout coming soon") + '</button>'
        : '<button type="button" class="course-detail-cta disabled" disabled aria-disabled="true">' + (locale === "bn" ? "এনরোলমেন্ট শিগগির চালু হবে" : "Enroll Now · Coming Soon") + '</button>';
  const cover = courseCoverMarkup(course, data, locale, escape);
  const backAction = context === "library" ? "library-back" : "catalog-back";
  const backLabel = context === "library"
    ? (locale === "bn" ? "লাইব্রেরিতে ফিরে যান" : "Back to Library")
    : (locale === "bn" ? "কোর্সে ফিরে যান" : "Back to courses");
  return '<section class="course-detail-view">' +
    '<button type="button" class="course-back-button" data-action="' + backAction + '">← ' + backLabel + '</button>' +
    '<div class="course-detail-hero">' + cover +
      '<div class="course-detail-copy"><span class="course-detail-kicker">' + escape(category?.title || (locale === "bn" ? "কোর্স" : "COURSE")) + '</span><h2>' + escape(title) + '</h2><p>' + escape(courseSummary(data, course, locale) || "") + '</p>' +
      '<div class="course-detail-badges"><span>' + escape(levelLabel(course.level, locale)) + '</span><span>' + escape(duration(course.estimated_minutes, locale)) + '</span><span>' + escape(languageLabel(course.language_mode, locale)) + '</span></div>' +
      '<div class="course-detail-commerce">' + courseRatingMarkup(course, locale) + coursePriceMarkup(course, locale) + '</div>' +
      (isEnrolled ? '<div class="course-detail-progress"><span>' + (locale === "bn" ? "আপনার অগ্রগতি" : "Your progress") + '</span><strong>' + Number(enrollment?.progress_percent || 0) + '%</strong><div><i style="width:' + Math.max(0, Math.min(100, Number(enrollment?.progress_percent || 0))) + '%"></i></div></div>' : '') +
      (context === "library" ? '<div class="course-detail-actions">' + primaryAction + '</div>' : "") + paidNotice +
      '</div></div>' + plannedNotice +
    (localization?.description ? '<section class="course-detail-section"><h3>' + (locale === "bn" ? "কোর্স পরিচিতি" : "About this course") + '</h3><p>' + escape(localization.description) + '</p></section>' : '') +
    (outcomes.length ? '<section class="course-detail-section"><h3>' + (locale === "bn" ? "যা শিখবেন" : "What you will learn") + '</h3><ul>' + outcomes.map((item) => '<li>' + escape(item) + '</li>').join("") + '</ul></section>' : '') +
    (prerequisites.length ? '<section class="course-detail-section"><h3>' + (locale === "bn" ? "পূর্বশর্ত" : "Prerequisites") + '</h3><ul>' + prerequisites.map((item) => '<li>' + escape(item) + '</li>').join("") + '</ul></section>' : '') +
    '<section class="course-detail-section"><div class="course-detail-section-head"><div><span class="course-catalog-eyebrow">' + (locale === "bn" ? "কোর্সের কাঠামো" : "COURSE STRUCTURE") + '</span><h3>' + (locale === "bn" ? "কারিকুলাম" : "Curriculum") + '</h3></div><span class="course-module-count">' + modules.length + (locale === "bn" ? "টি মডিউল" : " modules") + '</span></div>' +
    (moduleMarkup || '<div class="course-empty-state"><strong>' + (locale === "bn" ? "কারিকুলাম প্রস্তুত হচ্ছে" : "Curriculum is being prepared") + '</strong><p>' + (locale === "bn" ? "কোর্সের মডিউল ও লেসন প্রকাশিত হলে এখানে দেখা যাবে।" : "Modules, topics, lessons and resources will appear here after they are published.") + '</p></div>') + '</section>' +
    (sharedResources.length ? '<section class="course-detail-section" aria-labelledby="course-shared-resources"><h3 id="course-shared-resources">'+
      (locale === "bn" ? "কোর্সের সাধারণ রিসোর্স" : "Course-wide resources")+'</h3>'+
      sharedResources.map(resource=>renderResource(resource,data,locale,escape)).join("")+'</section>' : '')+
    (context === "catalog" ? '<footer class="course-enroll-dock"><div><strong>' + escape(title) + '</strong>' + coursePriceMarkup(course,locale) + '</div><div class="course-detail-actions">' + primaryAction + '</div></footer>' : '') + '</section>';
}



function renderResource(resource, data, locale, escape) {
  const title = localized(data.learning_resource_localizations, "resource_id", resource.id, locale, "title", resource.provider || resource.resource_type);
  const description = localized(data.learning_resource_localizations, "resource_id", resource.id, locale, "description", "");
  const url = /^https?:\/\//i.test(resource.source_url || "") ? resource.source_url : "";
  if (!url) return "";
  return '<a class="course-resource-link" href="' + escape(url) + '" target="_blank" rel="noopener noreferrer"><span><strong>' + escape(title) + '</strong>' + (description ? '<small>' + escape(description) + '</small>' : '') + '</span><span aria-hidden="true">↗</span></a>';
}

function uniqueCatalogCourses(input) {
  const ids = new Set(), slugs = new Set();
  const rows = input.filter(row => row.visibility === "public" && ["published","planned"].includes(row.status))
    .sort((a,b) => Number(b.status==="published") - Number(a.status==="published"));
  return rows.filter(row => {
    const slug = String(row.slug || "").trim().toLowerCase();
    if (ids.has(row.id) || (slug && slugs.has(slug))) return false;
    ids.add(row.id);
    if (slug) slugs.add(slug);
    return true;
  });
}
export function renderCatalogPage(data, state, escape) {
  const locale = state.locale === "bn" ? "bn" : "en";
  const copy = (en,bn) => locale==="bn" ? bn : en;
  const query = String(state.search || "").trim().toLocaleLowerCase();
  const categories = categoryList(data,locale);
  const names = new Map(categories.map(item=>[item.id,item.title]));
  const courses = uniqueCatalogCourses(data.platform_courses || []);
  const selected = courses.find(course=>course.id===state.courseId);
  if (selected) return renderCatalogCourseDetail(data,state,escape);
  const active = Number(Boolean(state.categoryId)) + Number(Boolean(state.level && state.level!=="all")) +
    Number(Boolean(state.language && state.language!=="all"));
  const notice = data._catalogAvailable === false
    ? '<div class="course-catalog-notice"><strong>' + copy("Course catalog is being connected","কোর্স ক্যাটালগ প্রস্তুত হচ্ছে") + '</strong><p>' +
      copy("Your private courses stay in My Library.","আপনার ব্যক্তিগত কোর্স লাইব্রেরিতে অক্ষত আছে।") + '</p></div>' : '';
  const opts = (choices,current) => choices.map(([key,label])=>'<option value="'+escape(key)+'"'+(key===current?' selected':'')+'>'+escape(label)+'</option>').join('');
  const controls = '<div class="catalog-compact-tools"><label class="course-catalog-search" for="course-catalog-search">' +
    '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4 4"/></svg>' +
    '<span class="sr-only">'+copy("Search courses","কোর্স খুঁজুন")+'</span><input id="course-catalog-search" type="search" value="'+escape(state.search || "")+
    '" placeholder="'+copy("Search courses","কোর্স খুঁজুন")+'" autocomplete="off"></label>' +
    '<button type="button" class="quiet catalog-filter-trigger" data-action="catalog-show-filters" aria-haspopup="dialog" aria-controls="catalog-filter-dialog">' +
    copy("Filter","ফিল্টার")+(active ? ' <span class="catalog-filter-count">'+active+'</span>' : '')+'</button></div>';
  const filters = '<dialog class="catalog-dialog" id="catalog-filter-dialog" aria-labelledby="catalog-filters-label"><form class="stack" data-form="catalog-filters">' +
    '<div class="section-head"><h2 id="catalog-filters-label">'+copy("Filter courses","কোর্স ফিল্টার")+'</h2><button type="button" class="quiet" data-action="catalog-close-filters">'+copy("Cancel","বাতিল")+'</button></div>' +
    '<label>'+copy("Subject","বিষয়")+'<select name="category">'+opts([["",copy("All subjects","সব বিষয়")],...categories.map(c=>[c.id,c.title])],state.categoryId || "")+'</select></label>' +
    '<label>'+copy("Level","লেভেল")+'<select name="level">'+opts([["all",copy("All levels","সব লেভেল")],...["beginner","foundational","intermediate","advanced"].map(x=>[x,levelLabel(x,locale)])],state.level || "all")+'</select></label>' +
    '<label>'+copy("Course language","কোর্সের ভাষা")+'<select name="language">'+opts([["all",copy("All languages","সব ভাষা")],["en","English"],["bn","বাংলা"],["both","বাংলা ও English"]],state.language || "all")+'</select></label>' +
    '<label>'+copy("Catalog display language","ক্যাটালগের ভাষা")+'<select name="locale">'+opts([["en","English"],["bn","বাংলা"]],locale)+'</select></label>' +
    '<div class="task-actions"><button type="button" class="quiet" data-action="catalog-reset-filters">'+copy("Clear filters","ফিল্টার মুছুন")+'</button><button type="submit" class="primary">'+copy("Apply filters","ফিল্টার প্রয়োগ")+'</button></div></form></dialog>';
  const add = '<dialog class="catalog-dialog" id="catalog-add-dialog" aria-labelledby="catalog-add-label"><form class="stack" data-form="course">' +
    '<div class="section-head"><h2 id="catalog-add-label">'+copy("Add a personal course","নিজের কোর্স যোগ করুন")+'</h2><button type="button" class="quiet" data-action="catalog-close-add">'+copy("Cancel","বাতিল")+'</button></div>' +
    '<p class="small">'+copy("This course is private and appears in My Library.","কোর্সটি শুধু আপনার লাইব্রেরিতে দেখা যাবে।")+'</p>' +
    '<label>'+copy("Course title","কোর্সের নাম")+'<input name="title" required maxlength="80"></label>' +
    '<label>'+copy("Priority","অগ্রাধিকার")+'<select name="priority"><option value="1">'+copy("Normal","সাধারণ")+'</option><option value="2">'+copy("Important","গুরুত্বপূর্ণ")+'</option><option value="3">'+copy("Exam focus","পরীক্ষার প্রস্তুতি")+'</option></select></label>' +
    '<button type="submit" class="primary">'+copy("Add to My Library","লাইব্রেরিতে যোগ করুন")+'</button></form></dialog>';
  // Use exactly one existing pilot course. Earlier deployments used alternate slugs.
  const pilot = ["fundamentals-of-computer-engineering","fundamental-of-computer-engineering","computer-fundamentals"]
    .map(slug=>courses.find(course=>course.slug===slug)).find(Boolean);
  const candidates = courses.filter(course =>
    (!state.categoryId || course.category_id===state.categoryId) &&
    (!state.level || state.level==="all" || course.level==="all" || course.level===state.level) &&
    (!state.language || state.language==="all" || course.language_mode==="both" || course.language_mode===state.language)
  );
  let results = 0;
  const shelf = (group,heading,items) => {
    let shown=0;
    const rows=items.map(course=>{
      const searchable=[courseTitle(data,course,locale),courseTitle(data,course,locale==="bn"?"en":"bn"),courseSummary(data,course,locale),course.slug,names.get(course.category_id)].filter(Boolean).join(" ").toLocaleLowerCase();
      const hidden=!searchable.includes(query);
      if(!hidden){shown++;results++;}
      return renderCourseCard(course,data,locale,escape,searchable,hidden);
    }).join("");
    return '<section class="catalog-product-shelf catalog-' + group + '" aria-labelledby="catalog-' + group + '-title">' +
      '<h3 id="catalog-' + group + '-title">' + heading + '</h3><div class="course-catalog-grid compact-course-grid">' + rows + '</div>' +
      '<p class="small catalog-shelf-empty" data-shelf-empty' + (shown?' hidden':'') + '>' + copy("No courses to show here.","এই সেকশনে এখন কোনো কোর্স নেই।") + '</p></section>';
  };
  const featuredShelf=shelf("featured",copy("Featured Courses","বিশেষ কোর্স"),candidates.filter(course=>course.id===pilot?.id));
  const upcomingShelf=shelf("upcoming",copy("Upcoming Courses","আসন্ন কোর্স"),candidates.filter(course=>course.id!==pilot?.id));
  return '<section class="course-marketplace compact-marketplace">' + notice + controls +
    '<header class="course-catalog-heading catalog-compact-heading"><div><h2>' + copy("Find your next skill","আপনার পরবর্তী দক্ষতা শিখুন") + '</h2>' +
    '<p class="course-catalog-result-count" role="status" aria-live="polite">'+results+copy(" courses","টি কোর্স")+'</p></div>' +
    '<button type="button" class="quiet catalog-add-trigger" data-action="catalog-show-add" aria-haspopup="dialog" aria-controls="catalog-add-dialog">'+copy("+ Add course","+ কোর্স যোগ করুন")+'</button></header>' +
    featuredShelf + upcomingShelf +
    '<div class="course-empty-state" data-catalog-empty'+(results?' hidden':'')+'><strong>'+copy("No courses found","কোনো কোর্স পাওয়া যায়নি")+'</strong><p>'+copy("Try another search or filter.","অন্যভাবে খুঁজুন বা ফিল্টার বদলান।")+'</p></div>' + filters + add + '</section>';
}

export function renderLibraryCourses(data, state, escape) {
  const locale = state.locale === "bn" ? "bn" : "en";
  const courses = data.platform_courses || [];
  const enrollments = (data.course_enrollments || []).filter((item) => item.status !== "cancelled");
  const rows = enrollments.map((enrollment) => ({
    enrollment,
    course: courses.find((course) => course.id === enrollment.course_id),
  })).filter((item) => item.course);
  if (!rows.length) {
    return '<div class="library-empty-state"><span class="library-empty-icon">▤</span><strong>' +
      (locale === "bn" ? "আপনার লাইব্রেরি এখনো খালি" : "Your library is ready for its first course") +
      '</strong><p>' + (locale === "bn" ? "Learning থেকে একটি প্রকাশিত কোর্সে এনরোল করলে সেটি এখানে চলে আসবে।" : "Enroll in an available course from Learning and it will appear here.") + '</p>' +
      '<button type="button" class="primary" data-action="go" data-route="learn">' + (locale === "bn" ? "কোর্স দেখুন" : "Explore courses") + '</button></div>';
  }
  return '<div class="' + (state.compact ? "profile-enrolled-grid" : "library-course-grid") + '">' +
    rows.map(({ enrollment, course }) => {
      const title = courseTitle(data, course, locale);
      const summary = courseSummary(data, course, locale);
      const progress = Math.max(0, Math.min(100, Number(enrollment.progress_percent || 0)));
      return '<article class="library-course-card">' + courseCoverMarkup(course, data, locale, escape) +
        '<div class="library-course-card-body"><span class="library-course-status">' + (enrollment.status === "completed" ? (locale === "bn" ? "সম্পন্ন" : "Completed") : (locale === "bn" ? "চলমান কোর্স" : "Enrolled")) + '</span>' +
        '<h3>' + escape(title) + '</h3><p>' + escape(summary) + '</p>' +
        '<div class="library-course-progress"><div><span>' + (locale === "bn" ? "অগ্রগতি" : "Progress") + '</span><strong>' + progress + '%</strong></div><i><b style="width:' + progress + '%"></b></i></div>' +
        '<div class="library-course-meta">' + courseRatingMarkup(course, locale) + coursePriceMarkup(course, locale) + '</div>' +
        '<button type="button" class="course-open-button" data-action="' + (state.action || "open-library-course") + '" data-id="' + escape(course.id) + '">' + (locale === "bn" ? "কোর্সের বিস্তারিত" : "View course details") + ' <span aria-hidden="true">→</span></button>' +
        '</div></article>';
    }).join("") + '</div>';
}

export function renderLibraryCourseDetail(data, state, escape) {
  const locale = state.locale === "bn" ? "bn" : "en";
  const course = (data.platform_courses || []).find((item) => item.id === state.courseId);
  if (!course) return '<div class="course-empty-state"><strong>' + (locale === "bn" ? "কোর্সটি পাওয়া যায়নি" : "Course not found") + '</strong></div>';
  const enrollment = (data.course_enrollments || []).find((item) => item.course_id === course.id && item.status !== "cancelled");
  if (!enrollment) return '<div class="course-empty-state"><strong>' + (locale === "bn" ? "এই কোর্সটি আপনার লাইব্রেরিতে নেই" : "This course is not in your library") + '</strong></div>';
  const category = categoryList(data, locale).find((item) => item.id === course.category_id);
  return renderCourseDetail(course, data, locale, escape, category, true, "library", enrollment);
}


export function renderCatalogCourseDetail(data, state, escape) {
  const locale = state.locale === "bn" ? "bn" : "en";
  const course = (data.platform_courses || []).find((item) =>
    item.id === state.courseId && ["published", "planned"].includes(item.status) && item.visibility === "public"
  );
  if (!course) {
    return '<div class="course-empty-state"><strong>' +
      (locale === "bn" ? "কোর্সটি পাওয়া যায়নি" : "Course not found") +
      '</strong><p>' + (locale === "bn" ? "কোর্সটি সরানো হয়েছে অথবা আর প্রকাশিত নেই।" : "This course may have been removed or is no longer available.") + '</p>' +
      '<button type="button" class="primary" data-action="catalog-back">' + (locale === "bn" ? "কোর্সে ফিরে যান" : "Back to courses") + '</button></div>';
  }
  const category = categoryList(data, locale).find((item) => item.id === course.category_id);
  const enrollment = (data.course_enrollments || []).find((item) =>
    item.course_id === course.id && item.status !== "cancelled"
  );
  return renderCourseDetail(course, data, locale, escape, category, Boolean(enrollment), "catalog", enrollment);
}
