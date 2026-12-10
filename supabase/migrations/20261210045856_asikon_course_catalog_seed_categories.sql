-- Seed the initial Computer Science & Technology taxonomy requested in the
-- Self-Learning Platform Master Prompt. This creates categories only; no
-- placeholder courses, instructors, prices, resources or learner data are added.

insert into public.asikon_course_categories (slug, sort_order, is_active)
values
  ('programming', 10, true),
  ('web-development', 20, true),
  ('mobile-development', 30, true),
  ('ai-machine-learning', 40, true),
  ('data-science-analytics', 50, true),
  ('cybersecurity', 60, true),
  ('database', 70, true),
  ('networking-cloud', 80, true),
  ('devops-software-engineering', 90, true),
  ('academic-computer-science', 100, true),
  ('ui-ux-game-development', 110, true),
  ('emerging-technology', 120, true)
on conflict (slug) do update
set sort_order = excluded.sort_order,
    is_active = true;

insert into public.asikon_course_category_localizations
  (category_id, locale, title, description)
select c.id, v.locale, v.title, v.description
from (values
  ('programming', 'en', 'Programming', 'Build strong programming fundamentals and problem-solving skills.'),
  ('programming', 'bn', 'প্রোগ্রামিং', 'প্রোগ্রামিংয়ের ভিত্তি ও সমস্যা সমাধানের দক্ষতা তৈরি করুন।'),
  ('web-development', 'en', 'Web Development', 'Design and build modern websites, APIs and full-stack products.'),
  ('web-development', 'bn', 'ওয়েব ডেভেলপমেন্ট', 'আধুনিক ওয়েবসাইট, API এবং ফুল-স্ট্যাক পণ্য তৈরি করুন।'),
  ('mobile-development', 'en', 'Mobile Development', 'Create Android, iOS and cross-platform mobile applications.'),
  ('mobile-development', 'bn', 'মোবাইল অ্যাপ ডেভেলপমেন্ট', 'Android, iOS এবং ক্রস-প্ল্যাটফর্ম মোবাইল অ্যাপ তৈরি করুন।'),
  ('ai-machine-learning', 'en', 'AI & Machine Learning', 'Learn machine learning, deep learning, generative AI and intelligent agents.'),
  ('ai-machine-learning', 'bn', 'এআই ও মেশিন লার্নিং', 'মেশিন লার্নিং, ডিপ লার্নিং, জেনারেটিভ এআই ও ইন্টেলিজেন্ট এজেন্ট শিখুন।'),
  ('data-science-analytics', 'en', 'Data Science & Analytics', 'Turn data into insights with statistics, analytics and engineering.'),
  ('data-science-analytics', 'bn', 'ডেটা সায়েন্স ও অ্যানালিটিক্স', 'পরিসংখ্যান, অ্যানালিটিক্স ও ইঞ্জিনিয়ারিং দিয়ে ডেটা থেকে ধারণা বের করুন।'),
  ('cybersecurity', 'en', 'Cybersecurity', 'Understand defensive security, testing and digital forensics.'),
  ('cybersecurity', 'bn', 'সাইবার সিকিউরিটি', 'ডিফেন্সিভ সিকিউরিটি, টেস্টিং ও ডিজিটাল ফরেনসিকস শিখুন।'),
  ('database', 'en', 'Database', 'Design, query, secure and optimize modern databases.'),
  ('database', 'bn', 'ডেটাবেজ', 'আধুনিক ডেটাবেজ ডিজাইন, কুয়েরি, সুরক্ষা ও অপটিমাইজ করুন।'),
  ('networking-cloud', 'en', 'Networking & Cloud', 'Learn networks, servers, cloud platforms and serverless systems.'),
  ('networking-cloud', 'bn', 'নেটওয়ার্কিং ও ক্লাউড', 'নেটওয়ার্ক, সার্ভার, ক্লাউড প্ল্যাটফর্ম ও সার্ভারলেস সিস্টেম শিখুন।'),
  ('devops-software-engineering', 'en', 'DevOps & Software Engineering', 'Build reliable software with Git, testing, CI/CD and architecture.'),
  ('devops-software-engineering', 'bn', 'ডেভঅপস ও সফটওয়্যার ইঞ্জিনিয়ারিং', 'Git, টেস্টিং, CI/CD ও আর্কিটেকচারের মাধ্যমে নির্ভরযোগ্য সফটওয়্যার তৈরি করুন।'),
  ('academic-computer-science', 'en', 'Academic Computer Science', 'Explore the mathematics and core theory behind computing.'),
  ('academic-computer-science', 'bn', 'একাডেমিক কম্পিউটার সায়েন্স', 'কম্পিউটিংয়ের গণিত ও মৌলিক তত্ত্ব শিখুন।'),
  ('ui-ux-game-development', 'en', 'UI/UX & Game Development', 'Design useful interfaces and build 2D or 3D games.'),
  ('ui-ux-game-development', 'bn', 'UI/UX ও গেম ডেভেলপমেন্ট', 'কার্যকর ইন্টারফেস ডিজাইন এবং 2D বা 3D গেম তৈরি করুন।'),
  ('emerging-technology', 'en', 'Emerging Technology', 'Explore blockchain, IoT, embedded systems and new computing fields.'),
  ('emerging-technology', 'bn', 'উদীয়মান প্রযুক্তি', 'ব্লকচেইন, IoT, এমবেডেড সিস্টেম ও নতুন কম্পিউটিং প্রযুক্তি জানুন।')
) as v(slug, locale, title, description)
join public.asikon_course_categories c on c.slug = v.slug
on conflict (category_id, locale) do update
set title = excluded.title,
    description = excluded.description;
