const FALLBACK_CATEGORIES = [
  { id: "programming", slug: "programming", en: "Programming", bn: "প্রোগ্রামিং", descriptionEn: "Build strong programming fundamentals and problem-solving skills.", descriptionBn: "প্রোগ্রামিংয়ের ভিত্তি ও সমস্যা সমাধানের দক্ষতা তৈরি করুন." },
  { id: "web-development", slug: "web-development", en: "Web Development", bn: "ওয়েব ডেভেলপমেন্ট", descriptionEn: "Design and build modern websites, APIs and full-stack products.", descriptionBn: "আধুনিক ওয়েবসাইট, API এবং ফুল-স্ট্যাক পণ্য তৈরি করুন." },
  { id: "mobile-development", slug: "mobile-development", en: "Mobile Development", bn: "মোবাইল অ্যাপ ডেভেলপমেন্ট", descriptionEn: "Create Android, iOS and cross-platform mobile applications.", descriptionBn: "Android, iOS এবং ক্রস-প্ল্যাটফর্ম মোবাইল অ্যাপ তৈরি করুন." },
  { id: "ai-machine-learning", slug: "ai-machine-learning", en: "AI & Machine Learning", bn: "এআই ও মেশিন লার্নিং", descriptionEn: "Learn machine learning, deep learning, generative AI and intelligent agents.", descriptionBn: "মেশিন লার্নিং, ডিপ লার্নিং, জেনারেটিভ এআই ও ইন্টেলিজেন্ট এজেন্ট শিখুন." },
  { id: "data-science-analytics", slug: "data-science-analytics", en: "Data Science & Analytics", bn: "ডেটা সায়েন্স ও অ্যানালিটিক্স", descriptionEn: "Turn data into insights with statistics, analytics and engineering.", descriptionBn: "পরিসংখ্যান, অ্যানালিটিক্স ও ইঞ্জিনিয়ারিং দিয়ে ডেটা থেকে ধারণা বের করুন." },
  { id: "database", slug: "database", en: "Database", bn: "ডেটাবেজ", descriptionEn: "Design, query, secure and optimize modern databases.", descriptionBn: "আধুনিক ডেটাবেজ ডিজাইন, কুয়েরি, সুরক্ষা ও অপটিমাইজ করুন." },
  { id: "networking-cloud", slug: "networking-cloud", en: "Networking & Cloud", bn: "নেটওয়ার্কিং ও ক্লাউড", descriptionEn: "Learn networks, servers, cloud platforms and serverless systems.", descriptionBn: "নেটওয়ার্ক, সার্ভার, ক্লাউড প্ল্যাটফর্ম ও সার্ভারলেস সিস্টেম শিখুন." },
  { id: "cybersecurity", slug: "cybersecurity", en: "Cybersecurity", bn: "সাইবার সিকিউরিটি", descriptionEn: "Understand defensive security, testing and digital forensics.", descriptionBn: "ডিফেন্সিভ সিকিউরিটি, টেস্টিং ও ডিজিটাল ফরেনসিকস শিখুন." },
  { id: "devops-software-engineering", slug: "devops-software-engineering", en: "DevOps & Software Engineering", bn: "ডেভঅপস ও সফটওয়্যার ইঞ্জিনিয়ারিং", descriptionEn: "Build reliable software with Git, testing, CI/CD and architecture.", descriptionBn: "Git, টেস্টিং, CI/CD ও আর্কিটেকচারের মাধ্যমে নির্ভরযোগ্য সফটওয়্যার তৈরি করুন." },
  { id: "academic-computer-science", slug: "academic-computer-science", en: "Academic Computer Science", bn: "একাডেমিক কম্পিউটার সায়েন্স", descriptionEn: "Explore the mathematics and core theory behind computing.", descriptionBn: "কম্পিউটিংয়ের গণিত ও মৌলিক তত্ত্ব শিখুন." },
  { id: "ui-ux-design", slug: "ui-ux-design", en: "UI/UX Design", bn: "UI/UX ডিজাইন", descriptionEn: "Research, prototype and design clear, accessible user experiences.", descriptionBn: "গবেষণা, প্রোটোটাইপ ও ব্যবহারবান্ধব ইন্টারফেস ডিজাইন করুন." },
  { id: "game-development", slug: "game-development", en: "Game Development", bn: "গেম ডেভেলপমেন্ট", descriptionEn: "Build 2D and 3D games with modern engines and workflows.", descriptionBn: "আধুনিক গেম ইঞ্জিন ও ওয়ার্কফ্লো দিয়ে 2D ও 3D গেম তৈরি করুন." },
  { id: "emerging-technology", slug: "emerging-technology", en: "Emerging Technology", bn: "উদীয়মান প্রযুক্তি", descriptionEn: "Explore blockchain, IoT, embedded systems and new computing fields.", descriptionBn: "ব্লকচেইন, IoT, এমবেডেড সিস্টেম ও নতুন কম্পিউটিং প্রযুক্তি জানুন." },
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

export function resolveCatalogCourse(data, slug) {
  const requestedSlug = String(slug || "").trim().toLowerCase();
  if (!requestedSlug) return null;
  const redirect = (data.course_slug_redirects || []).find((item) => item.old_slug === requestedSlug);
  const canonicalSlug = redirect?.new_slug || requestedSlug;
  return (data.platform_courses || []).find((course) =>
    course.slug === canonicalSlug
    && course.visibility === "public"
    && ["planned", "published"].includes(course.status)
  ) || null;
}

function courseSummary(data, course, locale) {
  return localized(data.course_localizations, "course_id", course.id, locale, "summary", "");
}

function renderCategoryCard(category, data, locale, search, escape) {
  const count = (data.platform_courses || []).filter((course) =>
    course.category_id === category.id && ["published", "planned"].includes(course.status) && course.visibility === "public"
  ).length;
  const searchable = (category.title + " " + category.description).toLocaleLowerCase();
  const countLabel = locale === "bn" ? count + "টি কোর্স" : count + (count === 1 ? " course" : " courses");
  return '<button type="button" class="course-category-card" data-action="catalog-category" data-id="' + escape(category.id) + '" data-catalog-search="' + escape(searchable) + '" ' + (search && !searchable.includes(search) ? "hidden" : "") + '>' +
    '<span class="course-category-mark">' + escape(category.title.slice(0, 1)) + '</span>' +
    '<span class="course-category-copy"><strong>' + escape(category.title) + '</strong><small>' + escape(category.description || (locale === "bn" ? "এই বিষয়ে শেখা শুরু করুন" : "Explore learning paths in this subject")) + '</small><span class="course-category-count">' + escape(countLabel) + '</span></span><span class="course-category-arrow" aria-hidden="true">›</span></button>';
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

function courseEngagementMarkup(course, data, locale, escape) {
  const stats = (data.course_catalog_stats || []).find((item) => item.course_id === course.id) || {};
  const viewers = Number(stats.unique_clickers || 0);
  const learners = Number(stats.learner_count || 0);
  const labels = locale === "bn"
    ? { viewers: "দেখেছে", learners: "শিখছে" }
    : { viewers: "viewed", learners: "learning" };
  return '<div class="course-card-stats" aria-label="' + escape(viewers + " " + labels.viewers + ", " + learners + " " + labels.learners) + '">' +
    '<span><i aria-hidden="true">↗</i><strong>' + viewers.toLocaleString(locale === "bn" ? "bn-BD" : "en-US") + '</strong><small>' + labels.viewers + '</small></span>' +
    '<span><i aria-hidden="true">●</i><strong>' + learners.toLocaleString(locale === "bn" ? "bn-BD" : "en-US") + '</strong><small>' + labels.learners + '</small></span>' +
    '</div>';
}

function renderCourseCard(course, data, locale, escape) {
  const title = courseTitle(data, course, locale);
  return '<article class="course-catalog-card">' +
    courseCoverMarkup(course, data, locale, escape) +
    '<div class="course-card-body course-card-body-minimal">' +
      '<h3 title="' + escape(title) + '">' + escape(title) + '</h3>' +
      '<div class="course-card-social-proof">' + courseRatingMarkup(course, locale) + courseEngagementMarkup(course, data, locale, escape) + '</div>' +
      '<button type="button" class="course-open-button" data-action="catalog-course" data-id="' + escape(course.id) + '">Go <span aria-hidden="true">→</span></button>' +
    '</div></article>';
}




function renderCourseDetail(course, data, locale, escape, category, isEnrolled = false, context = "catalog", enrollment = null, userId = "") {
  const title = courseTitle(data, course, locale);
  const localization = (data.course_localizations || []).find((row) => row.course_id === course.id && row.locale === locale)
    || (data.course_localizations || []).find((row) => row.course_id === course.id);
  const modules = (data.course_modules || []).filter((item) => item.course_id === course.id).sort((a, b) => a.sort_order - b.sort_order);
  const outcomes = Array.isArray(localization?.learning_outcomes) ? localization.learning_outcomes : [];
  const prerequisites = Array.isArray(localization?.prerequisites) ? localization.prerequisites : [];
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
      ? '<button type="button" class="primary course-detail-cta" data-action="enroll-course" data-id="' + escape(course.id) + '">' + (locale === "bn" ? "এখনই ফ্রিতে এনরোল করুন" : "Enroll for free") + '</button>'
      : course.status === "published"
        ? '<button type="button" class="course-detail-cta disabled" disabled>' + (locale === "bn" ? "পেমেন্ট শিগগির চালু হবে" : "Checkout coming soon") + '</button>'
        : '<span class="course-enrolled-pill coming">' + (locale === "bn" ? "শিগগির আসছে" : "Coming soon") + '</span>';
  const learningLoop = isEnrolled && context === "library"
    ? renderLearningLoopPreview(course, data, locale, escape, enrollment, userId || "")
    : "";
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
      '<div class="course-detail-actions">' + primaryAction + '</div>' + paidNotice +
      '</div></div>' + plannedNotice +
    learningLoop +
    (localization?.description ? '<section class="course-detail-section"><h3>' + (locale === "bn" ? "কোর্স পরিচিতি" : "About this course") + '</h3><p>' + escape(localization.description) + '</p></section>' : '') +
    (outcomes.length ? '<section class="course-detail-section"><h3>' + (locale === "bn" ? "যা শিখবেন" : "What you will learn") + '</h3><ul>' + outcomes.map((item) => '<li>' + escape(item) + '</li>').join("") + '</ul></section>' : '') +
    (prerequisites.length ? '<section class="course-detail-section"><h3>' + (locale === "bn" ? "পূর্বশর্ত" : "Prerequisites") + '</h3><ul>' + prerequisites.map((item) => '<li>' + escape(item) + '</li>').join("") + '</ul></section>' : '') +
    '<section class="course-detail-section"><div class="course-detail-section-head"><div><span class="course-catalog-eyebrow">' + (locale === "bn" ? "কোর্সের কাঠামো" : "COURSE STRUCTURE") + '</span><h3>' + (locale === "bn" ? "কারিকুলাম" : "Curriculum") + '</h3></div><span class="course-module-count">' + modules.length + (locale === "bn" ? "টি মডিউল" : " modules") + '</span></div>' +
    (moduleMarkup || '<div class="course-empty-state"><strong>' + (locale === "bn" ? "কারিকুলাম প্রস্তুত হচ্ছে" : "Curriculum is being prepared") + '</strong><p>' + (locale === "bn" ? "কোর্সের মডিউল ও লেসন প্রকাশিত হলে এখানে দেখা যাবে।" : "Modules, topics, lessons and resources will appear here after they are published.") + '</p></div>') + '</section></section>';
}



function renderResource(resource, data, locale, escape) {
  const title = localized(data.learning_resource_localizations, "resource_id", resource.id, locale, "title", resource.provider || resource.resource_type);
  const description = localized(data.learning_resource_localizations, "resource_id", resource.id, locale, "description", "");
  const url = /^https?:\/\//i.test(resource.source_url || "") ? resource.source_url : "";
  if (!url) return "";
  return '<a class="course-resource-link" href="' + escape(url) + '" target="_blank" rel="noopener noreferrer"><span><strong>' + escape(title) + '</strong>' + (description ? '<small>' + escape(description) + '</small>' : '') + '</span><span aria-hidden="true">↗</span></a>';
}

export function renderCatalogPage(data, state, escape) {
  const locale = state.locale === "bn" ? "bn" : "en";
  const search = (state.search || "").trim().toLocaleLowerCase();
  const categories = categoryList(data, locale);
  const courses = (data.platform_courses || []).filter((course) => ["published", "planned"].includes(course.status) && course.visibility === "public");
  const category = categories.find((item) => item.id === state.categoryId);
  const selectedCourse = courses.find((item) => item.id === state.courseId);
  const enrollment = selectedCourse
    ? (data.course_enrollments || []).find((item) => item.course_id === selectedCourse.id && item.status !== "cancelled")
    : null;
  const header = '<div class="course-catalog-heading"><div><span class="course-catalog-eyebrow">ASIKON LEARNING MARKETPLACE</span><h2>' +
    (locale === "bn" ? "আপনার পরবর্তী দক্ষতা শিখুন" : "Find your next skill") + '</h2><p>' +
    (locale === "bn" ? "কোর্স বেছে নিন, বিস্তারিত দেখুন এবং নিজের শেখার যাত্রা শুরু করুন।" : "Compare course outlines, ratings and pricing, then start learning when enrollment opens.") +
    '</p></div><div class="course-locale-switch" role="group" aria-label="Course language"><button type="button" data-action="catalog-locale" data-value="en" class="' + (locale === "en" ? "active" : "") + '" aria-pressed="' + (locale === "en") + '">EN</button><button type="button" data-action="catalog-locale" data-value="bn" class="' + (locale === "bn" ? "active" : "") + '" aria-pressed="' + (locale === "bn") + '">বাংলা</button></div></div>';
  const notice = data._catalogAvailable === false
    ? '<div class="course-catalog-notice"><strong>' + (locale === "bn" ? "কোর্স ক্যাটালগ প্রস্তুত হচ্ছে" : "Course catalog is being connected") + '</strong><p>' + (locale === "bn" ? "ক্যাটালগ ডেটাবেজ যুক্ত হলে প্রকাশিত কোর্সগুলো এখানে দেখা যাবে। আপনার আগের ব্যক্তিগত কোর্স অক্ষত আছে।" : "The course catalog is not available yet. Your personal courses and study records remain intact.") + '</p></div>'
    : "";
  if (selectedCourse) {
    return header + notice + renderCourseDetail(selectedCourse, data, locale, escape, category, Boolean(enrollment), "catalog", enrollment);
  }
  const searchBox = '<label class="course-catalog-search"><span aria-hidden="true">⌕</span><input id="course-catalog-search" type="search" value="' + escape(state.search || "") + '" placeholder="' + (locale === "bn" ? "কোর্সের নাম বা বিষয় খুঁজুন..." : "Search courses and skills...") + '" autocomplete="off"></label>';
  const categoryChips = '<div class="course-category-chips" aria-label="Filter by category">' +
    '<button type="button" class="course-category-chip ' + (!state.categoryId ? "active" : "") + '" data-action="catalog-category" data-id="">' + (locale === "bn" ? "সব কোর্স" : "All courses") + '</button>' +
    categories.map((item) => '<button type="button" class="course-category-chip ' + (state.categoryId === item.id ? "active" : "") + '" data-action="catalog-category" data-id="' + escape(item.id) + '">' + escape(item.title) + '</button>').join("") +
    '</div>';
  const filters = '<div class="course-catalog-filters"><label><span>' + (locale === "bn" ? "লেভেল" : "Level") + '</span><select data-change="catalog-level"><option value="all" ' + ((state.level || "all") === "all" ? "selected" : "") + '>All levels</option><option value="beginner" ' + (state.level === "beginner" ? "selected" : "") + '>Beginner</option><option value="foundational" ' + (state.level === "foundational" ? "selected" : "") + '>Foundational</option><option value="intermediate" ' + (state.level === "intermediate" ? "selected" : "") + '>Intermediate</option><option value="advanced" ' + (state.level === "advanced" ? "selected" : "") + '>Advanced</option></select></label><label><span>' + (locale === "bn" ? "ভাষা" : "Language") + '</span><select data-change="catalog-language"><option value="all" ' + ((state.language || "all") === "all" ? "selected" : "") + '>All languages</option><option value="en" ' + (state.language === "en" ? "selected" : "") + '>English</option><option value="bn" ' + (state.language === "bn" ? "selected" : "") + '>বাংলা</option><option value="both" ' + (state.language === "both" ? "selected" : "") + '>বাংলা ও English</option></select></label><span class="course-catalog-result-count">' + courses.length + (locale === "bn" ? "টি কোর্স" : " courses") + '</span></div>';
  const visibleCourses = courses.filter((course) => {
    const title = courseTitle(data, course, locale).toLocaleLowerCase();
    const summary = courseSummary(data, course, locale).toLocaleLowerCase();
    const categoryTitle = categoryList(data, locale).find((item) => item.id === course.category_id)?.title || "";
    const searchable = (title + " " + summary + " " + course.slug + " " + categoryTitle).toLocaleLowerCase();
    return (!search || searchable.includes(search))
      && (!state.categoryId || course.category_id === state.categoryId)
      && ((state.level || "all") === "all" || course.level === "all" || course.level === state.level)
      && ((state.language || "all") === "all" || course.language_mode === "both" || course.language_mode === state.language);
  });
  const grid = visibleCourses.length
    ? '<div class="course-catalog-grid">' + visibleCourses.map((course) => renderCourseCard(course, data, locale, escape)).join("") + '</div>'
    : '<div class="course-empty-state"><strong>' + (locale === "bn" ? "কোনো কোর্স পাওয়া যায়নি" : "No courses found") + '</strong><p>' + (locale === "bn" ? "অন্য কোনো বিষয় বা সার্চ দিয়ে চেষ্টা করুন।" : "Try another category or search term.") + '</p></div>';
  return '<section class="course-marketplace">' + header + notice + searchBox + categoryChips + filters + grid + '</section>';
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
  return renderCourseDetail(course, data, locale, escape, category, true, "library", enrollment, state.userId || "");
}


function renderLearningLoopPreview(course, data, locale, escape, enrollment, userId) {
  const bn = locale === "bn";
  const modules = (data.course_modules || []).filter((item) => item.course_id === course.id).sort((a,b) => a.sort_order-b.sort_order);
  const topics = modules.flatMap((module) => (data.course_topics || [])
    .filter((topic) => topic.module_id === module.id)
    .sort((a,b) => a.sort_order-b.sort_order)
    .map((topic) => ({
      ...topic,
      title: localized(data.course_topic_localizations, "topic_id", topic.id, locale, "title", titleFromSlug(topic.slug)),
      moduleTitle: localized(data.course_module_localizations, "module_id", module.id, locale, "title", titleFromSlug(module.slug)),
    })));
  const key = "asikon-learning-loop:" + String(userId || "guest") + ":" + course.id;
  const persisted = (data.course_learning_states || []).find((row) => row.course_id === course.id) || null;
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(key) || "{}") || {}; } catch {}
  const levelValue = persisted?.learner_level || saved.level;
  const level = ["beginner","intermediate","advanced"].includes(levelValue) ? levelValue : "beginner";
  const today = new Date().toLocaleDateString("en-CA", { timeZone: data.profile?.timezone || "Asia/Dhaka" });
  const sameDay = persisted?.daily_checklist?.date === today;
  const checkedState = sameDay ? (persisted.daily_checklist.checked || {}) : {};
  const plannedIds = sameDay && Array.isArray(persisted?.daily_checklist?.items)
    ? persisted.daily_checklist.items : (Array.isArray(persisted?.next_day_plan) ? persisted.next_day_plan : []);
  const selected = plannedIds.length
    ? plannedIds.map(id => topics.find(topic => topic.id === id)).filter(Boolean)
    : topics.slice(0, 5);
  const completed = selected.filter((topic) => checkedState[topic.id]).length;
  const levelLabel = bn ? {beginner:"শুরুর স্তর",intermediate:"মধ্যম স্তর",advanced:"উন্নত স্তর"}[level] : {beginner:"Beginner",intermediate:"Intermediate",advanced:"Advanced"}[level];
  const checklist = selected.length
    ? selected.map((topic,index) => '<label class="loop-task"><input type="checkbox" data-loop-task="' + escape(topic.id) + '" ' + (checkedState[topic.id] ? "checked" : "") + '><span><strong>' + escape(topic.title) + '</strong><small>' + escape(topic.moduleTitle) + ' · ' + (bn ? "পড়ুন ও অনুশীলন করুন" : "Learn and practise") + '</small></span></label>').join("")
    : '<p class="course-empty-note">' + (bn ? "রোডম্যাপ তৈরি করতে আগে কোর্সের টপিক প্রকাশ করুন।" : "Publish course topics to generate your roadmap.") + '</p>';
  const progress = selected.length ? Math.round(completed / selected.length * 100) : 0;
  const resources = (data.learning_resources || []).filter((resource) => resource.course_id === course.id && resource.status === "published").slice(0,4);
  return '<section class="learning-loop-panel" data-loop-course="' + escape(course.id) + '" data-loop-key="' + escape(key) + '">' +
    '<div class="learning-loop-heading"><div><span class="course-catalog-eyebrow">' + (bn ? "আপনার ব্যক্তিগত শেখার পরিকল্পনা" : "YOUR PERSONAL LEARNING LOOP") + '</span><h3>' + (bn ? "আজকের শেখার পরিকল্পনা" : "Your learning plan") + '</h3><p>' + (bn ? "আপনার লেভেল ও অনুশীলনের অগ্রগতি অনুযায়ী শেখা সাজান।" : "A course workspace for your level, daily practice and learning evidence.") + '</p></div><span class="learning-loop-badge">' + (bn ? "পাইলট" : "PILOT") + '</span></div>' +
    '<div class="learning-loop-level"><label for="loop-level-' + escape(course.id) + '">' + (bn ? "আপনার বর্তমান লেভেল" : "Your current level") + '</label><select id="loop-level-' + escape(course.id) + '" data-loop-level><option value="beginner" ' + (level==="beginner"?"selected":"") + '>' + (bn?"শুরুর স্তর":"Beginner") + '</option><option value="intermediate" ' + (level==="intermediate"?"selected":"") + '>' + (bn?"মধ্যম স্তর":"Intermediate") + '</option><option value="advanced" ' + (level==="advanced"?"selected":"") + '>' + (bn?"উন্নত স্তর":"Advanced") + '</option></select></div>' +
    '<div class="learning-loop-progress"><div><span>' + (bn ? "আজকের তালিকা" : "TODAY'S CHECKLIST") + '</span><strong>' + completed + '/' + selected.length + '</strong></div><div class="loop-progress-track"><i style="width:' + progress + '%"></i></div></div>' +
    '<div class="learning-loop-tasks">' + checklist + '</div>' +
    '<div class="learning-loop-evidence"><strong>' + (bn ? "শেখার প্রমাণ" : "Evidence of learning") + '</strong><p>' + (bn ? "শুধু কাজ শেষ করলেই দক্ষতা নিশ্চিত হয় না। পরবর্তী ধাপে Topic Quiz ও ব্যাখ্যাসহ উত্তর দিয়ে বোঝাপড়া যাচাই করা হবে।" : "Checking a task is not proof of mastery. Topic quizzes and explained answers will be used to assess understanding.") + '</p></div>' +
    (resources.length ? '<div class="learning-loop-resources"><strong>' + (bn ? "কোর্সের রিসোর্স" : "Course resources") + '</strong>' + resources.map(resource => renderResource(resource,data,locale,escape)).join("") + '</div>' : '') +
    '<div class="learning-loop-next"><div><strong>' + (bn ? "পরবর্তী ধাপ" : "Next step") + '</strong><p>' + (bn ? "আজকের অনুশীলন ও কুইজের ফল অনুযায়ী পরের দিনের পরিকল্পনা তৈরি হবে।" : "Tomorrow’s plan will adapt to practice and quiz evidence.") + '</p></div><button type="button" disabled title="' + (bn?"ভয়েস চেক-ইন এখনো চালু হয়নি":"Voice check-in is not enabled yet") + '">' + (bn ? "ভয়েস চেক-ইন শিগগির" : "Voice check-in · coming soon") + '</button></div>' +
    '<p class="learning-loop-note">' + (bn ? "প্রিভিউ: লেভেল ও চেকলিস্ট এই ডিভাইসে সংরক্ষিত হয়; সার্ভার-সিঙ্ক, ডায়াগনস্টিক অ্যাসেসমেন্ট, AI রোডম্যাপ ও ভয়েস চেক-ইন এখনো যুক্ত হয়নি।" : "UI preview: level and checklist are stored on this device only. Server sync, diagnostic assessment, AI roadmap and voice check-in are not connected yet.") + '</p>' +
    '</section>';
}
