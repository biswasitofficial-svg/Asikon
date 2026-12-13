-- Asikon Course Catalog v2
-- Additive, idempotent migration. Keeps the 123 original course rows and all
-- learner records; 89 canonical courses are exposed after 60 legacy slugs redirect.
-- Source: resources/catalog/v2/courses_v2.json and old_to_new_mapping.csv.

-- 1) Expand the category taxonomy to 13 active categories.
WITH requested(slug, sort_order, title_en, title_bn) AS (
VALUES
  ('programming', 10, 'Programming', 'প্রোগ্রামিং'),
  ('web-development', 20, 'Web Development', 'ওয়েব ডেভেলপমেন্ট'),
  ('mobile-development', 30, 'Mobile Development', 'মোবাইল অ্যাপ ডেভেলপমেন্ট'),
  ('ai-machine-learning', 40, 'AI & Machine Learning', 'এআই ও মেশিন লার্নিং'),
  ('data-science-analytics', 50, 'Data Science & Analytics', 'ডেটা সায়েন্স ও অ্যানালিটিক্স'),
  ('database', 60, 'Database', 'ডেটাবেজ'),
  ('networking-cloud', 70, 'Networking & Cloud', 'নেটওয়ার্কিং ও ক্লাউড'),
  ('cybersecurity', 80, 'Cybersecurity', 'সাইবার সিকিউরিটি'),
  ('devops-software-engineering', 90, 'DevOps & Software Engineering', 'ডেভঅপস ও সফটওয়্যার ইঞ্জিনিয়ারিং'),
  ('academic-computer-science', 100, 'Academic Computer Science', 'একাডেমিক কম্পিউটার সায়েন্স'),
  ('ui-ux-design', 110, 'UI/UX Design', 'UI/UX ডিজাইন'),
  ('game-development', 120, 'Game Development', 'গেম ডেভেলপমেন্ট'),
  ('emerging-technology', 130, 'Emerging Technology', 'উদীয়মান প্রযুক্তি')
)
INSERT INTO public.asikon_course_categories (slug, sort_order, is_active)
SELECT slug, sort_order, true FROM requested
ON CONFLICT (slug) DO UPDATE
SET sort_order = excluded.sort_order,
    is_active = true,
    updated_at = now();

UPDATE public.asikon_course_categories
SET is_active = false, updated_at = now()
WHERE slug = 'ui-ux-game-development';

WITH requested(slug, title_en, title_bn) AS (
VALUES
  ('programming', 'Programming', 'প্রোগ্রামিং'),
  ('web-development', 'Web Development', 'ওয়েব ডেভেলপমেন্ট'),
  ('mobile-development', 'Mobile Development', 'মোবাইল অ্যাপ ডেভেলপমেন্ট'),
  ('ai-machine-learning', 'AI & Machine Learning', 'এআই ও মেশিন লার্নিং'),
  ('data-science-analytics', 'Data Science & Analytics', 'ডেটা সায়েন্স ও অ্যানালিটিক্স'),
  ('database', 'Database', 'ডেটাবেজ'),
  ('networking-cloud', 'Networking & Cloud', 'নেটওয়ার্কিং ও ক্লাউড'),
  ('cybersecurity', 'Cybersecurity', 'সাইবার সিকিউরিটি'),
  ('devops-software-engineering', 'DevOps & Software Engineering', 'ডেভঅপস ও সফটওয়্যার ইঞ্জিনিয়ারিং'),
  ('academic-computer-science', 'Academic Computer Science', 'একাডেমিক কম্পিউটার সায়েন্স'),
  ('ui-ux-design', 'UI/UX Design', 'UI/UX ডিজাইন'),
  ('game-development', 'Game Development', 'গেম ডেভেলপমেন্ট'),
  ('emerging-technology', 'Emerging Technology', 'উদীয়মান প্রযুক্তি')
)
INSERT INTO public.asikon_course_category_localizations (category_id, locale, title)
SELECT c.id, v.locale, v.title
FROM requested r
JOIN public.asikon_course_categories c ON c.slug = r.slug
CROSS JOIN LATERAL (
  VALUES ('en'::text, r.title_en), ('bn'::text, r.title_bn)
) AS v(locale, title)
ON CONFLICT (category_id, locale) DO UPDATE
SET title = excluded.title;

-- 2) Create every category/subcategory pair with bilingual labels.
WITH requested(category_slug, sort_order, slug, title_en, title_bn) AS (
VALUES
  ('programming', 10, 'foundations', 'Foundations', 'প্রোগ্রামিংয়ের ভিত্তি'),
  ('programming', 20, 'languages', 'Languages', 'প্রোগ্রামিং ভাষা'),
  ('programming', 30, 'concepts', 'Concepts', 'প্রোগ্রামিং ধারণা'),
  ('web-development', 10, 'frontend', 'Frontend', 'ফ্রন্টএন্ড'),
  ('web-development', 20, 'backend', 'Backend', 'ব্যাকএন্ড'),
  ('web-development', 30, 'full-stack', 'Full Stack', 'ফুল-স্ট্যাক'),
  ('mobile-development', 10, 'native', 'Native', 'নেটিভ অ্যাপ ডেভেলপমেন্ট'),
  ('mobile-development', 20, 'cross-platform', 'Cross-platform', 'ক্রস-প্ল্যাটফর্ম অ্যাপ ডেভেলপমেন্ট'),
  ('ai-machine-learning', 10, 'foundations', 'Foundations', 'এআই ও মেশিন লার্নিংয়ের ভিত্তি'),
  ('ai-machine-learning', 20, 'core-ml', 'Core ML', 'মেশিন লার্নিংয়ের মূল বিষয়'),
  ('ai-machine-learning', 30, 'applied-ai', 'Applied AI', 'ব্যবহারিক এআই'),
  ('ai-machine-learning', 40, 'generative-ai', 'Generative AI', 'জেনারেটিভ এআই'),
  ('ai-machine-learning', 50, 'frameworks', 'Frameworks', 'মেশিন লার্নিং ফ্রেমওয়ার্ক'),
  ('data-science-analytics', 10, 'foundations', 'Foundations', 'ডেটা সায়েন্সের ভিত্তি'),
  ('data-science-analytics', 20, 'analysis', 'Analysis', 'ডেটা বিশ্লেষণ'),
  ('data-science-analytics', 30, 'bi-tools', 'BI Tools', 'বিজনেস ইন্টেলিজেন্স টুলস'),
  ('data-science-analytics', 40, 'advanced', 'Advanced', 'উন্নত বিশ্লেষণ'),
  ('database', 10, 'foundations', 'Foundations', 'ডেটাবেজের ভিত্তি'),
  ('database', 20, 'systems', 'Systems', 'ডেটাবেজ সিস্টেম'),
  ('database', 30, 'backend-as-a-service', 'Backend-as-a-Service', 'ব্যাকএন্ড-অ্যাজ-এ-সার্ভিস'),
  ('database', 40, 'operations', 'Operations', 'ডেটাবেজ পরিচালনা'),
  ('networking-cloud', 10, 'networking', 'Networking', 'নেটওয়ার্কিং'),
  ('networking-cloud', 20, 'servers', 'Servers', 'সার্ভার'),
  ('networking-cloud', 30, 'cloud', 'Cloud', 'ক্লাউড'),
  ('cybersecurity', 10, 'foundations', 'Foundations', 'সাইবার নিরাপত্তার ভিত্তি'),
  ('cybersecurity', 20, 'defensive', 'Defensive', 'ডিফেন্সিভ সিকিউরিটি'),
  ('cybersecurity', 30, 'offensive-ethical', 'Offensive (Ethical)', 'এথিক্যাল হ্যাকিং'),
  ('cybersecurity', 40, 'forensics', 'Forensics', 'ডিজিটাল ফরেনসিকস'),
  ('devops-software-engineering', 10, 'engineering', 'Engineering', 'সফটওয়্যার ইঞ্জিনিয়ারিং'),
  ('devops-software-engineering', 20, 'tools', 'Tools', 'ডেভঅপস টুলস'),
  ('devops-software-engineering', 30, 'containers-and-iac', 'Containers & IaC', 'কনটেইনার ও ইনফ্রাস্ট্রাকচার অ্যাজ কোড'),
  ('devops-software-engineering', 40, 'delivery', 'Delivery', 'সফটওয়্যার ডেলিভারি'),
  ('devops-software-engineering', 50, 'quality', 'Quality', 'সফটওয়্যার কোয়ালিটি'),
  ('academic-computer-science', 10, 'mathematics', 'Mathematics', 'গণিত'),
  ('academic-computer-science', 20, 'theory', 'Theory', 'কম্পিউটার বিজ্ঞানের তত্ত্ব'),
  ('academic-computer-science', 30, 'systems', 'Systems', 'কম্পিউটার সিস্টেম'),
  ('academic-computer-science', 40, 'applied', 'Applied', 'ব্যবহারিক কম্পিউটার বিজ্ঞান'),
  ('ui-ux-design', 10, 'design', 'Design', 'UI/UX ডিজাইন'),
  ('game-development', 10, 'foundations', 'Foundations', 'গেম ডেভেলপমেন্টের ভিত্তি'),
  ('game-development', 20, 'engines', 'Engines', 'গেম ইঞ্জিন'),
  ('emerging-technology', 10, 'blockchain', 'Blockchain', 'ব্লকচেইন'),
  ('emerging-technology', 20, 'hardware', 'Hardware', 'হার্ডওয়্যার'),
  ('emerging-technology', 30, 'frontier', 'Frontier', 'উদীয়মান প্রযুক্তি')
)
INSERT INTO public.asikon_course_subcategories (category_id, slug, sort_order, is_active)
SELECT c.id, r.slug, r.sort_order, true
FROM requested r
JOIN public.asikon_course_categories c ON c.slug = r.category_slug
ON CONFLICT (category_id, slug) DO UPDATE
SET sort_order = excluded.sort_order,
    is_active = true,
    updated_at = now();

WITH requested(category_slug, slug, title_en, title_bn) AS (
VALUES
  ('programming', 'foundations', 'Foundations', 'প্রোগ্রামিংয়ের ভিত্তি'),
  ('programming', 'languages', 'Languages', 'প্রোগ্রামিং ভাষা'),
  ('programming', 'concepts', 'Concepts', 'প্রোগ্রামিং ধারণা'),
  ('web-development', 'frontend', 'Frontend', 'ফ্রন্টএন্ড'),
  ('web-development', 'backend', 'Backend', 'ব্যাকএন্ড'),
  ('web-development', 'full-stack', 'Full Stack', 'ফুল-স্ট্যাক'),
  ('mobile-development', 'native', 'Native', 'নেটিভ অ্যাপ ডেভেলপমেন্ট'),
  ('mobile-development', 'cross-platform', 'Cross-platform', 'ক্রস-প্ল্যাটফর্ম অ্যাপ ডেভেলপমেন্ট'),
  ('ai-machine-learning', 'foundations', 'Foundations', 'এআই ও মেশিন লার্নিংয়ের ভিত্তি'),
  ('ai-machine-learning', 'core-ml', 'Core ML', 'মেশিন লার্নিংয়ের মূল বিষয়'),
  ('ai-machine-learning', 'applied-ai', 'Applied AI', 'ব্যবহারিক এআই'),
  ('ai-machine-learning', 'generative-ai', 'Generative AI', 'জেনারেটিভ এআই'),
  ('ai-machine-learning', 'frameworks', 'Frameworks', 'মেশিন লার্নিং ফ্রেমওয়ার্ক'),
  ('data-science-analytics', 'foundations', 'Foundations', 'ডেটা সায়েন্সের ভিত্তি'),
  ('data-science-analytics', 'analysis', 'Analysis', 'ডেটা বিশ্লেষণ'),
  ('data-science-analytics', 'bi-tools', 'BI Tools', 'বিজনেস ইন্টেলিজেন্স টুলস'),
  ('data-science-analytics', 'advanced', 'Advanced', 'উন্নত বিশ্লেষণ'),
  ('database', 'foundations', 'Foundations', 'ডেটাবেজের ভিত্তি'),
  ('database', 'systems', 'Systems', 'ডেটাবেজ সিস্টেম'),
  ('database', 'backend-as-a-service', 'Backend-as-a-Service', 'ব্যাকএন্ড-অ্যাজ-এ-সার্ভিস'),
  ('database', 'operations', 'Operations', 'ডেটাবেজ পরিচালনা'),
  ('networking-cloud', 'networking', 'Networking', 'নেটওয়ার্কিং'),
  ('networking-cloud', 'servers', 'Servers', 'সার্ভার'),
  ('networking-cloud', 'cloud', 'Cloud', 'ক্লাউড'),
  ('cybersecurity', 'foundations', 'Foundations', 'সাইবার নিরাপত্তার ভিত্তি'),
  ('cybersecurity', 'defensive', 'Defensive', 'ডিফেন্সিভ সিকিউরিটি'),
  ('cybersecurity', 'offensive-ethical', 'Offensive (Ethical)', 'এথিক্যাল হ্যাকিং'),
  ('cybersecurity', 'forensics', 'Forensics', 'ডিজিটাল ফরেনসিকস'),
  ('devops-software-engineering', 'engineering', 'Engineering', 'সফটওয়্যার ইঞ্জিনিয়ারিং'),
  ('devops-software-engineering', 'tools', 'Tools', 'ডেভঅপস টুলস'),
  ('devops-software-engineering', 'containers-and-iac', 'Containers & IaC', 'কনটেইনার ও ইনফ্রাস্ট্রাকচার অ্যাজ কোড'),
  ('devops-software-engineering', 'delivery', 'Delivery', 'সফটওয়্যার ডেলিভারি'),
  ('devops-software-engineering', 'quality', 'Quality', 'সফটওয়্যার কোয়ালিটি'),
  ('academic-computer-science', 'mathematics', 'Mathematics', 'গণিত'),
  ('academic-computer-science', 'theory', 'Theory', 'কম্পিউটার বিজ্ঞানের তত্ত্ব'),
  ('academic-computer-science', 'systems', 'Systems', 'কম্পিউটার সিস্টেম'),
  ('academic-computer-science', 'applied', 'Applied', 'ব্যবহারিক কম্পিউটার বিজ্ঞান'),
  ('ui-ux-design', 'design', 'Design', 'UI/UX ডিজাইন'),
  ('game-development', 'foundations', 'Foundations', 'গেম ডেভেলপমেন্টের ভিত্তি'),
  ('game-development', 'engines', 'Engines', 'গেম ইঞ্জিন'),
  ('emerging-technology', 'blockchain', 'Blockchain', 'ব্লকচেইন'),
  ('emerging-technology', 'hardware', 'Hardware', 'হার্ডওয়্যার'),
  ('emerging-technology', 'frontier', 'Frontier', 'উদীয়মান প্রযুক্তি')
)
INSERT INTO public.asikon_course_subcategory_localizations (subcategory_id, locale, title)
SELECT s.id, v.locale, v.title
FROM requested r
JOIN public.asikon_course_categories c ON c.slug = r.category_slug
JOIN public.asikon_course_subcategories s
  ON s.category_id = c.id AND s.slug = r.slug
CROSS JOIN LATERAL (
  VALUES ('en'::text, r.title_en), ('bn'::text, r.title_bn)
) AS v(locale, title)
ON CONFLICT (subcategory_id, locale) DO UPDATE
SET title = excluded.title;

-- 3) Upsert the 89 canonical courses. Existing status, price, cover, rating,
-- owner, curriculum and publication metadata are preserved.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.asikon_platform_roles WHERE role = 'admin'
  ) THEN
    RAISE EXCEPTION 'Course Catalog v2 requires the existing platform admin owner.';
  END IF;
END
$$;

WITH requested(category_slug, sort_order, slug, subcategory_slug, level, title_en, title_bn) AS (
VALUES
  ('programming', 10, 'programming-fundamentals', 'foundations', 'beginner', 'Programming Fundamentals', 'প্রোগ্রামিংয়ের মৌলিক বিষয়'),
  ('programming', 20, 'c-programming', 'languages', 'beginner', 'C Programming', 'C প্রোগ্রামিং'),
  ('programming', 30, 'c-plus-plus-programming', 'languages', 'beginner', 'C++ Programming', 'C++ প্রোগ্রামিং'),
  ('programming', 40, 'python-programming', 'languages', 'beginner', 'Python Programming & Problem Solving', 'Python প্রোগ্রামিং ও সমস্যা সমাধান'),
  ('programming', 50, 'java-programming', 'languages', 'beginner', 'Java Programming', 'Java প্রোগ্রামিং'),
  ('programming', 60, 'javascript-programming', 'languages', 'beginner', 'JavaScript Programming (Core & Browser)', 'JavaScript প্রোগ্রামিং (কোর ও ব্রাউজার)'),
  ('programming', 70, 'object-oriented-programming', 'concepts', 'intermediate', 'Object-Oriented Programming', 'অবজেক্ট-ওরিয়েন্টেড প্রোগ্রামিং'),
  ('programming', 80, 'data-structures-and-algorithms', 'concepts', 'intermediate', 'Data Structures & Algorithms', 'ডেটা স্ট্রাকচার ও অ্যালগরিদম'),
  ('programming', 90, 'competitive-programming', 'concepts', 'advanced', 'Competitive Programming', 'কম্পিটিটিভ প্রোগ্রামিং'),
  ('web-development', 10, 'html-css-responsive-design', 'frontend', 'beginner', 'HTML, CSS & Responsive Web Design', 'HTML, CSS ও রেসপনসিভ ওয়েব ডিজাইন'),
  ('web-development', 20, 'react-js', 'frontend', 'intermediate', 'React.js', 'React.js'),
  ('web-development', 30, 'next-js', 'frontend', 'intermediate', 'Next.js', 'Next.js'),
  ('web-development', 40, 'node-js-and-express', 'backend', 'intermediate', 'Node.js & Express', 'Node.js ও Express'),
  ('web-development', 50, 'php-and-laravel', 'backend', 'intermediate', 'PHP & Laravel', 'PHP ও Laravel'),
  ('web-development', 60, 'python-and-django', 'backend', 'intermediate', 'Python & Django', 'Python ও Django'),
  ('web-development', 70, 'rest-api-development', 'backend', 'intermediate', 'REST API Development', 'REST API ডেভেলপমেন্ট'),
  ('web-development', 80, 'full-stack-web-development-mern', 'full-stack', 'intermediate', 'Full Stack Web Development (MERN)', 'ফুল-স্ট্যাক ওয়েব ডেভেলপমেন্ট (MERN)'),
  ('mobile-development', 10, 'android-development', 'native', 'intermediate', 'Android Development (Kotlin & Java)', 'Android অ্যাপ ডেভেলপমেন্ট (Kotlin ও Java)'),
  ('mobile-development', 20, 'ios-development-with-swift', 'native', 'intermediate', 'iOS Development with Swift', 'Swift দিয়ে iOS অ্যাপ ডেভেলপমেন্ট'),
  ('mobile-development', 30, 'flutter-development', 'cross-platform', 'intermediate', 'Flutter Development', 'Flutter ডেভেলপমেন্ট'),
  ('mobile-development', 40, 'react-native-development', 'cross-platform', 'intermediate', 'React Native Development', 'React Native ডেভেলপমেন্ট'),
  ('ai-machine-learning', 10, 'introduction-to-artificial-intelligence', 'foundations', 'beginner', 'Introduction to Artificial Intelligence', 'কৃত্রিম বুদ্ধিমত্তার পরিচিতি'),
  ('ai-machine-learning', 20, 'mathematics-for-machine-learning', 'foundations', 'intermediate', 'Mathematics for Machine Learning (Linear Algebra, Calculus, Probability)', 'মেশিন লার্নিংয়ের গণিত (লিনিয়ার অ্যালজেব্রা, ক্যালকুলাস, সম্ভাব্যতা)'),
  ('ai-machine-learning', 30, 'machine-learning-fundamentals', 'core-ml', 'intermediate', 'Machine Learning Fundamentals', 'মেশিন লার্নিংয়ের মৌলিক বিষয়'),
  ('ai-machine-learning', 40, 'neural-networks-and-deep-learning', 'core-ml', 'advanced', 'Neural Networks & Deep Learning', 'নিউরাল নেটওয়ার্ক ও ডিপ লার্নিং'),
  ('ai-machine-learning', 50, 'natural-language-processing', 'applied-ai', 'advanced', 'Natural Language Processing', 'ন্যাচারাল ল্যাঙ্গুয়েজ প্রসেসিং (NLP)'),
  ('ai-machine-learning', 60, 'computer-vision', 'applied-ai', 'advanced', 'Computer Vision', 'কম্পিউটার ভিশন'),
  ('ai-machine-learning', 70, 'generative-ai-and-llms', 'generative-ai', 'intermediate', 'Generative AI, LLMs & Prompt Engineering', 'জেনারেটিভ AI, LLM ও প্রম্পট ইঞ্জিনিয়ারিং'),
  ('ai-machine-learning', 80, 'llm-applications-rag-and-agents', 'generative-ai', 'advanced', 'LLM Applications: RAG & AI Agents', 'LLM অ্যাপ্লিকেশন: RAG ও AI এজেন্ট'),
  ('ai-machine-learning', 90, 'tensorflow', 'frameworks', 'intermediate', 'TensorFlow', 'TensorFlow'),
  ('ai-machine-learning', 100, 'pytorch', 'frameworks', 'intermediate', 'PyTorch', 'PyTorch'),
  ('data-science-analytics', 10, 'introduction-to-data-science', 'foundations', 'beginner', 'Introduction to Data Science', 'ডেটা সায়েন্সের পরিচিতি'),
  ('data-science-analytics', 20, 'python-for-data-science-and-ai', 'foundations', 'beginner', 'Python for Data Science & AI', 'ডেটা সায়েন্স ও AI-এর জন্য Python'),
  ('data-science-analytics', 30, 'statistics-for-data-science', 'foundations', 'beginner', 'Statistics for Data Science', 'ডেটা সায়েন্সের পরিসংখ্যান'),
  ('data-science-analytics', 40, 'data-analysis-with-numpy-pandas', 'analysis', 'intermediate', 'Data Analysis with NumPy & Pandas (EDA)', 'NumPy ও Pandas দিয়ে ডেটা অ্যানালাইসিস (EDA)'),
  ('data-science-analytics', 50, 'data-visualization', 'analysis', 'intermediate', 'Data Visualization', 'ডেটা ভিজ্যুয়ালাইজেশন'),
  ('data-science-analytics', 60, 'power-bi', 'bi-tools', 'intermediate', 'Power BI', 'Power BI'),
  ('data-science-analytics', 70, 'tableau', 'bi-tools', 'intermediate', 'Tableau', 'Tableau'),
  ('data-science-analytics', 80, 'data-mining-and-predictive-analytics', 'advanced', 'advanced', 'Data Mining & Predictive Analytics', 'ডেটা মাইনিং ও প্রেডিক্টিভ অ্যানালিটিক্স'),
  ('data-science-analytics', 90, 'data-engineering-and-big-data', 'advanced', 'advanced', 'Data Engineering & Big Data', 'ডেটা ইঞ্জিনিয়ারিং ও বিগ ডেটা'),
  ('database', 10, 'database-fundamentals-and-design', 'foundations', 'beginner', 'Database Fundamentals & Design', 'ডেটাবেজের মৌলিক বিষয় ও ডিজাইন'),
  ('database', 20, 'sql', 'foundations', 'beginner', 'SQL (incl. SQL for Data Analysis)', 'SQL (ডেটা বিশ্লেষণসহ)'),
  ('database', 30, 'mysql-and-postgresql', 'systems', 'intermediate', 'Relational Databases: MySQL & PostgreSQL', 'রিলেশনাল ডেটাবেজ: MySQL ও PostgreSQL'),
  ('database', 40, 'mongodb', 'systems', 'intermediate', 'MongoDB', 'MongoDB'),
  ('database', 50, 'supabase-firebase-mobile-backend', 'backend-as-a-service', 'intermediate', 'Supabase & Firebase (App Backend)', 'Supabase ও Firebase (অ্যাপ ব্যাকএন্ড)'),
  ('database', 60, 'database-administration-and-performance', 'operations', 'advanced', 'Database Administration & Query Optimization', 'ডেটাবেজ অ্যাডমিনিস্ট্রেশন ও কুয়েরি অপটিমাইজেশন'),
  ('networking-cloud', 10, 'networking-fundamentals-tcp-ip', 'networking', 'beginner', 'Networking Fundamentals & TCP/IP', 'নেটওয়ার্কিংয়ের মৌলিক বিষয় ও TCP/IP'),
  ('networking-cloud', 20, 'routing-switching-ccna', 'networking', 'advanced', 'Routing & Switching (CCNA Preparation)', 'রাউটিং ও সুইচিং (CCNA প্রস্তুতি)'),
  ('networking-cloud', 30, 'linux-server-administration', 'servers', 'intermediate', 'Linux Server Administration', 'Linux সার্ভার অ্যাডমিনিস্ট্রেশন'),
  ('networking-cloud', 40, 'windows-server-administration', 'servers', 'intermediate', 'Windows Server Administration', 'Windows সার্ভার অ্যাডমিনিস্ট্রেশন'),
  ('networking-cloud', 50, 'aws-fundamentals', 'cloud', 'beginner', 'AWS Fundamentals & Cloud Practitioner', 'AWS-এর মৌলিক বিষয় ও Cloud Practitioner'),
  ('networking-cloud', 60, 'azure-fundamentals', 'cloud', 'beginner', 'Azure Fundamentals', 'Azure-এর মৌলিক বিষয়'),
  ('networking-cloud', 70, 'google-cloud-fundamentals', 'cloud', 'beginner', 'Google Cloud Fundamentals', 'Google Cloud-এর মৌলিক বিষয়'),
  ('networking-cloud', 80, 'serverless-and-edge-computing', 'cloud', 'intermediate', 'Serverless & Edge Computing (Cloudflare)', 'সার্ভারলেস ও এজ কম্পিউটিং (Cloudflare)'),
  ('cybersecurity', 10, 'cybersecurity-fundamentals', 'foundations', 'beginner', 'Cybersecurity Fundamentals', 'সাইবার সিকিউরিটির মৌলিক বিষয়'),
  ('cybersecurity', 20, 'network-security', 'defensive', 'intermediate', 'Network Security', 'নেটওয়ার্ক সিকিউরিটি'),
  ('cybersecurity', 30, 'soc-analyst', 'defensive', 'advanced', 'SOC Analyst', 'SOC অ্যানালিস্ট'),
  ('cybersecurity', 40, 'cloud-security', 'defensive', 'advanced', 'Cloud Security', 'ক্লাউড সিকিউরিটি'),
  ('cybersecurity', 50, 'ethical-hacking-and-penetration-testing', 'offensive-ethical', 'advanced', 'Ethical Hacking & Penetration Testing', 'এথিক্যাল হ্যাকিং ও পেনিট্রেশন টেস্টিং'),
  ('cybersecurity', 60, 'web-application-security', 'offensive-ethical', 'intermediate', 'Web Application Security', 'ওয়েব অ্যাপ্লিকেশন সিকিউরিটি'),
  ('cybersecurity', 70, 'cryptography', 'foundations', 'intermediate', 'Cryptography', 'ক্রিপ্টোগ্রাফি'),
  ('cybersecurity', 80, 'digital-forensics', 'forensics', 'advanced', 'Digital Forensics', 'ডিজিটাল ফরেনসিকস'),
  ('cybersecurity', 90, 'malware-analysis', 'forensics', 'advanced', 'Malware Analysis', 'ম্যালওয়্যার অ্যানালাইসিস'),
  ('devops-software-engineering', 10, 'software-engineering-fundamentals', 'engineering', 'beginner', 'Software Engineering Fundamentals', 'সফটওয়্যার ইঞ্জিনিয়ারিংয়ের মৌলিক বিষয়'),
  ('devops-software-engineering', 20, 'software-architecture', 'engineering', 'advanced', 'Software Architecture', 'সফটওয়্যার আর্কিটেকচার'),
  ('devops-software-engineering', 30, 'git-and-github', 'tools', 'beginner', 'Git & GitHub', 'Git ও GitHub'),
  ('devops-software-engineering', 40, 'linux-command-line-and-bash', 'tools', 'beginner', 'Linux Command Line & Bash (incl. Linux for Security)', 'Linux কমান্ড লাইন ও Bash (সিকিউরিটিসহ)'),
  ('devops-software-engineering', 50, 'docker', 'containers-and-iac', 'intermediate', 'Docker', 'Docker'),
  ('devops-software-engineering', 60, 'kubernetes', 'containers-and-iac', 'advanced', 'Kubernetes', 'Kubernetes'),
  ('devops-software-engineering', 70, 'terraform', 'containers-and-iac', 'advanced', 'Terraform', 'Terraform'),
  ('devops-software-engineering', 80, 'ci-cd-with-github-actions', 'delivery', 'intermediate', 'CI/CD with GitHub Actions', 'GitHub Actions দিয়ে CI/CD'),
  ('devops-software-engineering', 90, 'software-testing-and-automation', 'quality', 'intermediate', 'Software Testing & Test Automation (Selenium/Playwright)', 'সফটওয়্যার টেস্টিং ও টেস্ট অটোমেশন (Selenium/Playwright)'),
  ('academic-computer-science', 10, 'discrete-mathematics', 'mathematics', 'beginner', 'Discrete Mathematics', 'ডিসক্রিট ম্যাথমেটিক্স'),
  ('academic-computer-science', 20, 'theory-of-computation-and-automata', 'theory', 'advanced', 'Theory of Computation & Automata', 'থিওরি অব কম্পিউটেশন ও অটোমাটা'),
  ('academic-computer-science', 30, 'compiler-design', 'theory', 'advanced', 'Compiler Design', 'কম্পাইলার ডিজাইন'),
  ('academic-computer-science', 40, 'operating-systems', 'systems', 'intermediate', 'Operating Systems', 'অপারেটিং সিস্টেম'),
  ('academic-computer-science', 50, 'digital-logic-and-computer-architecture', 'systems', 'intermediate', 'Digital Logic & Computer Architecture', 'ডিজিটাল লজিক ও কম্পিউটার আর্কিটেকচার'),
  ('academic-computer-science', 60, 'parallel-and-distributed-systems', 'systems', 'advanced', 'Parallel & Distributed Systems', 'প্যারালাল ও ডিস্ট্রিবিউটেড সিস্টেম'),
  ('academic-computer-science', 70, 'computer-graphics', 'applied', 'intermediate', 'Computer Graphics', 'কম্পিউটার গ্রাফিক্স'),
  ('ui-ux-design', 10, 'ui-ux-design-with-figma', 'design', 'beginner', 'UI/UX Design with Figma', 'Figma দিয়ে UI/UX ডিজাইন'),
  ('ui-ux-design', 20, 'design-systems', 'design', 'advanced', 'Design Systems', 'ডিজাইন সিস্টেম'),
  ('game-development', 10, 'game-development-fundamentals', 'foundations', 'beginner', 'Game Development Fundamentals (2D & 3D)', 'গেম ডেভেলপমেন্টের মৌলিক বিষয় (2D ও 3D)'),
  ('game-development', 20, 'unity-game-development', 'engines', 'intermediate', 'Unity Game Development', 'Unity গেম ডেভেলপমেন্ট'),
  ('game-development', 30, 'unreal-engine', 'engines', 'advanced', 'Unreal Engine', 'Unreal Engine'),
  ('emerging-technology', 10, 'blockchain-and-smart-contracts', 'blockchain', 'intermediate', 'Blockchain & Smart Contracts (Solidity)', 'ব্লকচেইন ও স্মার্ট কন্ট্রাক্ট (Solidity)'),
  ('emerging-technology', 20, 'embedded-systems-and-arduino', 'hardware', 'beginner', 'Embedded Systems & Arduino', 'এমবেডেড সিস্টেম ও Arduino'),
  ('emerging-technology', 30, 'internet-of-things-iot', 'hardware', 'intermediate', 'Internet of Things (IoT)', 'ইন্টারনেট অব থিংস (IoT)'),
  ('emerging-technology', 40, 'robotics', 'hardware', 'advanced', 'Robotics', 'রোবোটিক্স'),
  ('emerging-technology', 50, 'quantum-computing', 'frontier', 'advanced', 'Quantum Computing', 'কোয়ান্টাম কম্পিউটিং')
),
admin_owner AS (
  SELECT user_id
  FROM public.asikon_platform_roles
  WHERE role = 'admin'
  ORDER BY created_at ASC
  LIMIT 1
)
INSERT INTO public.asikon_platform_courses
  (slug, category_id, subcategory_id, owner_id, level, language_mode, status, visibility, sort_order, estimated_minutes, regular_price_paisa)
SELECT
  r.slug, c.id, s.id, o.user_id, r.level, 'both', 'planned', 'public', row_number() OVER (ORDER BY c.sort_order, r.sort_order)::integer, 0, 0
FROM requested r
JOIN public.asikon_course_categories c ON c.slug = r.category_slug
JOIN public.asikon_course_subcategories s
  ON s.category_id = c.id AND s.slug = r.subcategory_slug
CROSS JOIN admin_owner o
ON CONFLICT (slug) DO UPDATE
SET category_id = excluded.category_id,
    subcategory_id = excluded.subcategory_id,
    level = excluded.level,
    sort_order = excluded.sort_order,
    updated_at = now();

WITH requested(slug, title_en, title_bn) AS (
VALUES
  ('programming-fundamentals', 'Programming Fundamentals', 'প্রোগ্রামিংয়ের মৌলিক বিষয়'),
  ('c-programming', 'C Programming', 'C প্রোগ্রামিং'),
  ('c-plus-plus-programming', 'C++ Programming', 'C++ প্রোগ্রামিং'),
  ('python-programming', 'Python Programming & Problem Solving', 'Python প্রোগ্রামিং ও সমস্যা সমাধান'),
  ('java-programming', 'Java Programming', 'Java প্রোগ্রামিং'),
  ('javascript-programming', 'JavaScript Programming (Core & Browser)', 'JavaScript প্রোগ্রামিং (কোর ও ব্রাউজার)'),
  ('object-oriented-programming', 'Object-Oriented Programming', 'অবজেক্ট-ওরিয়েন্টেড প্রোগ্রামিং'),
  ('data-structures-and-algorithms', 'Data Structures & Algorithms', 'ডেটা স্ট্রাকচার ও অ্যালগরিদম'),
  ('competitive-programming', 'Competitive Programming', 'কম্পিটিটিভ প্রোগ্রামিং'),
  ('html-css-responsive-design', 'HTML, CSS & Responsive Web Design', 'HTML, CSS ও রেসপনসিভ ওয়েব ডিজাইন'),
  ('react-js', 'React.js', 'React.js'),
  ('next-js', 'Next.js', 'Next.js'),
  ('node-js-and-express', 'Node.js & Express', 'Node.js ও Express'),
  ('php-and-laravel', 'PHP & Laravel', 'PHP ও Laravel'),
  ('python-and-django', 'Python & Django', 'Python ও Django'),
  ('rest-api-development', 'REST API Development', 'REST API ডেভেলপমেন্ট'),
  ('full-stack-web-development-mern', 'Full Stack Web Development (MERN)', 'ফুল-স্ট্যাক ওয়েব ডেভেলপমেন্ট (MERN)'),
  ('android-development', 'Android Development (Kotlin & Java)', 'Android অ্যাপ ডেভেলপমেন্ট (Kotlin ও Java)'),
  ('ios-development-with-swift', 'iOS Development with Swift', 'Swift দিয়ে iOS অ্যাপ ডেভেলপমেন্ট'),
  ('flutter-development', 'Flutter Development', 'Flutter ডেভেলপমেন্ট'),
  ('react-native-development', 'React Native Development', 'React Native ডেভেলপমেন্ট'),
  ('introduction-to-artificial-intelligence', 'Introduction to Artificial Intelligence', 'কৃত্রিম বুদ্ধিমত্তার পরিচিতি'),
  ('mathematics-for-machine-learning', 'Mathematics for Machine Learning (Linear Algebra, Calculus, Probability)', 'মেশিন লার্নিংয়ের গণিত (লিনিয়ার অ্যালজেব্রা, ক্যালকুলাস, সম্ভাব্যতা)'),
  ('machine-learning-fundamentals', 'Machine Learning Fundamentals', 'মেশিন লার্নিংয়ের মৌলিক বিষয়'),
  ('neural-networks-and-deep-learning', 'Neural Networks & Deep Learning', 'নিউরাল নেটওয়ার্ক ও ডিপ লার্নিং'),
  ('natural-language-processing', 'Natural Language Processing', 'ন্যাচারাল ল্যাঙ্গুয়েজ প্রসেসিং (NLP)'),
  ('computer-vision', 'Computer Vision', 'কম্পিউটার ভিশন'),
  ('generative-ai-and-llms', 'Generative AI, LLMs & Prompt Engineering', 'জেনারেটিভ AI, LLM ও প্রম্পট ইঞ্জিনিয়ারিং'),
  ('llm-applications-rag-and-agents', 'LLM Applications: RAG & AI Agents', 'LLM অ্যাপ্লিকেশন: RAG ও AI এজেন্ট'),
  ('tensorflow', 'TensorFlow', 'TensorFlow'),
  ('pytorch', 'PyTorch', 'PyTorch'),
  ('introduction-to-data-science', 'Introduction to Data Science', 'ডেটা সায়েন্সের পরিচিতি'),
  ('python-for-data-science-and-ai', 'Python for Data Science & AI', 'ডেটা সায়েন্স ও AI-এর জন্য Python'),
  ('statistics-for-data-science', 'Statistics for Data Science', 'ডেটা সায়েন্সের পরিসংখ্যান'),
  ('data-analysis-with-numpy-pandas', 'Data Analysis with NumPy & Pandas (EDA)', 'NumPy ও Pandas দিয়ে ডেটা অ্যানালাইসিস (EDA)'),
  ('data-visualization', 'Data Visualization', 'ডেটা ভিজ্যুয়ালাইজেশন'),
  ('power-bi', 'Power BI', 'Power BI'),
  ('tableau', 'Tableau', 'Tableau'),
  ('data-mining-and-predictive-analytics', 'Data Mining & Predictive Analytics', 'ডেটা মাইনিং ও প্রেডিক্টিভ অ্যানালিটিক্স'),
  ('data-engineering-and-big-data', 'Data Engineering & Big Data', 'ডেটা ইঞ্জিনিয়ারিং ও বিগ ডেটা'),
  ('database-fundamentals-and-design', 'Database Fundamentals & Design', 'ডেটাবেজের মৌলিক বিষয় ও ডিজাইন'),
  ('sql', 'SQL (incl. SQL for Data Analysis)', 'SQL (ডেটা বিশ্লেষণসহ)'),
  ('mysql-and-postgresql', 'Relational Databases: MySQL & PostgreSQL', 'রিলেশনাল ডেটাবেজ: MySQL ও PostgreSQL'),
  ('mongodb', 'MongoDB', 'MongoDB'),
  ('supabase-firebase-mobile-backend', 'Supabase & Firebase (App Backend)', 'Supabase ও Firebase (অ্যাপ ব্যাকএন্ড)'),
  ('database-administration-and-performance', 'Database Administration & Query Optimization', 'ডেটাবেজ অ্যাডমিনিস্ট্রেশন ও কুয়েরি অপটিমাইজেশন'),
  ('networking-fundamentals-tcp-ip', 'Networking Fundamentals & TCP/IP', 'নেটওয়ার্কিংয়ের মৌলিক বিষয় ও TCP/IP'),
  ('routing-switching-ccna', 'Routing & Switching (CCNA Preparation)', 'রাউটিং ও সুইচিং (CCNA প্রস্তুতি)'),
  ('linux-server-administration', 'Linux Server Administration', 'Linux সার্ভার অ্যাডমিনিস্ট্রেশন'),
  ('windows-server-administration', 'Windows Server Administration', 'Windows সার্ভার অ্যাডমিনিস্ট্রেশন'),
  ('aws-fundamentals', 'AWS Fundamentals & Cloud Practitioner', 'AWS-এর মৌলিক বিষয় ও Cloud Practitioner'),
  ('azure-fundamentals', 'Azure Fundamentals', 'Azure-এর মৌলিক বিষয়'),
  ('google-cloud-fundamentals', 'Google Cloud Fundamentals', 'Google Cloud-এর মৌলিক বিষয়'),
  ('serverless-and-edge-computing', 'Serverless & Edge Computing (Cloudflare)', 'সার্ভারলেস ও এজ কম্পিউটিং (Cloudflare)'),
  ('cybersecurity-fundamentals', 'Cybersecurity Fundamentals', 'সাইবার সিকিউরিটির মৌলিক বিষয়'),
  ('network-security', 'Network Security', 'নেটওয়ার্ক সিকিউরিটি'),
  ('soc-analyst', 'SOC Analyst', 'SOC অ্যানালিস্ট'),
  ('cloud-security', 'Cloud Security', 'ক্লাউড সিকিউরিটি'),
  ('ethical-hacking-and-penetration-testing', 'Ethical Hacking & Penetration Testing', 'এথিক্যাল হ্যাকিং ও পেনিট্রেশন টেস্টিং'),
  ('web-application-security', 'Web Application Security', 'ওয়েব অ্যাপ্লিকেশন সিকিউরিটি'),
  ('cryptography', 'Cryptography', 'ক্রিপ্টোগ্রাফি'),
  ('digital-forensics', 'Digital Forensics', 'ডিজিটাল ফরেনসিকস'),
  ('malware-analysis', 'Malware Analysis', 'ম্যালওয়্যার অ্যানালাইসিস'),
  ('software-engineering-fundamentals', 'Software Engineering Fundamentals', 'সফটওয়্যার ইঞ্জিনিয়ারিংয়ের মৌলিক বিষয়'),
  ('software-architecture', 'Software Architecture', 'সফটওয়্যার আর্কিটেকচার'),
  ('git-and-github', 'Git & GitHub', 'Git ও GitHub'),
  ('linux-command-line-and-bash', 'Linux Command Line & Bash (incl. Linux for Security)', 'Linux কমান্ড লাইন ও Bash (সিকিউরিটিসহ)'),
  ('docker', 'Docker', 'Docker'),
  ('kubernetes', 'Kubernetes', 'Kubernetes'),
  ('terraform', 'Terraform', 'Terraform'),
  ('ci-cd-with-github-actions', 'CI/CD with GitHub Actions', 'GitHub Actions দিয়ে CI/CD'),
  ('software-testing-and-automation', 'Software Testing & Test Automation (Selenium/Playwright)', 'সফটওয়্যার টেস্টিং ও টেস্ট অটোমেশন (Selenium/Playwright)'),
  ('discrete-mathematics', 'Discrete Mathematics', 'ডিসক্রিট ম্যাথমেটিক্স'),
  ('theory-of-computation-and-automata', 'Theory of Computation & Automata', 'থিওরি অব কম্পিউটেশন ও অটোমাটা'),
  ('compiler-design', 'Compiler Design', 'কম্পাইলার ডিজাইন'),
  ('operating-systems', 'Operating Systems', 'অপারেটিং সিস্টেম'),
  ('digital-logic-and-computer-architecture', 'Digital Logic & Computer Architecture', 'ডিজিটাল লজিক ও কম্পিউটার আর্কিটেকচার'),
  ('parallel-and-distributed-systems', 'Parallel & Distributed Systems', 'প্যারালাল ও ডিস্ট্রিবিউটেড সিস্টেম'),
  ('computer-graphics', 'Computer Graphics', 'কম্পিউটার গ্রাফিক্স'),
  ('ui-ux-design-with-figma', 'UI/UX Design with Figma', 'Figma দিয়ে UI/UX ডিজাইন'),
  ('design-systems', 'Design Systems', 'ডিজাইন সিস্টেম'),
  ('game-development-fundamentals', 'Game Development Fundamentals (2D & 3D)', 'গেম ডেভেলপমেন্টের মৌলিক বিষয় (2D ও 3D)'),
  ('unity-game-development', 'Unity Game Development', 'Unity গেম ডেভেলপমেন্ট'),
  ('unreal-engine', 'Unreal Engine', 'Unreal Engine'),
  ('blockchain-and-smart-contracts', 'Blockchain & Smart Contracts (Solidity)', 'ব্লকচেইন ও স্মার্ট কন্ট্রাক্ট (Solidity)'),
  ('embedded-systems-and-arduino', 'Embedded Systems & Arduino', 'এমবেডেড সিস্টেম ও Arduino'),
  ('internet-of-things-iot', 'Internet of Things (IoT)', 'ইন্টারনেট অব থিংস (IoT)'),
  ('robotics', 'Robotics', 'রোবোটিক্স'),
  ('quantum-computing', 'Quantum Computing', 'কোয়ান্টাম কম্পিউটিং')
)
INSERT INTO public.asikon_course_localizations (course_id, locale, title)
SELECT p.id, v.locale, v.title
FROM requested r
JOIN public.asikon_platform_courses p ON p.slug = r.slug
CROSS JOIN LATERAL (
  VALUES ('en'::text, r.title_en), ('bn'::text, r.title_bn)
) AS v(locale, title)
ON CONFLICT (course_id, locale) DO UPDATE
SET title = excluded.title;uino', 'Embedded Systems & Arduino', 'এমবেডেড সিস্টেম ও Arduino'),
  ('internet-of-things-iot', 'Internet of Things (IoT)', 'ইন্টারনেট অব থিংস (IoT)'),
  ('robotics', 'Robotics', 'রোবোটিক্স'),
  ('quantum-computing', 'Quantum Computing', 'কোয়ান্টাম কম্পিউটিং')
)
INSERT INTO public.asikon_course_localizations (course_id, locale, title)
SELECT p.id, v.locale, v.title
FROM requested r
JOIN public.asikon_platform_courses p ON p.slug = r.slug
CROSS JOIN LATERAL (
  VALUES ('en'::text, r.title_en), ('bn'::text, r.title_bn)
) AS v(locale, title)
ON CONFLICT (course_id, locale) DO UPDATE
SET title = excluded.title;

-- 4) Preserve old slugs as permanent redirects and archive their old course rows.
CREATE TABLE IF NOT EXISTS public.asikon_course_slug_redirects (
  old_slug text PRIMARY KEY
    REFERENCES public.asikon_platform_courses(slug) ON UPDATE CASCADE ON DELETE RESTRICT,
  new_slug text NOT NULL
    REFERENCES public.asikon_platform_courses(slug) ON UPDATE CASCADE ON DELETE RESTRICT,
  old_course_id uuid NOT NULL UNIQUE
    REFERENCES public.asikon_platform_courses(id) ON DELETE RESTRICT,
  new_course_id uuid NOT NULL
    REFERENCES public.asikon_platform_courses(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT asikon_course_slug_redirects_distinct_check CHECK (old_slug <> new_slug)
);

ALTER TABLE public.asikon_course_slug_redirects ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.asikon_course_slug_redirects FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.asikon_course_slug_redirects TO authenticated;
DROP POLICY IF EXISTS asikon_course_slug_redirects_read_authenticated
  ON public.asikon_course_slug_redirects;
CREATE POLICY asikon_course_slug_redirects_read_authenticated
  ON public.asikon_course_slug_redirects
  FOR SELECT TO authenticated
  USING (true);

CREATE INDEX IF NOT EXISTS asikon_course_slug_redirects_old_course_id_idx
  ON public.asikon_course_slug_redirects (old_course_id);

COMMENT ON TABLE public.asikon_course_slug_redirects IS
  'Legacy course slug and course ID to canonical Course Catalog v2 slug and course ID. Read-only to authenticated app users.';

INSERT INTO public.asikon_course_slug_redirects
  (old_slug, new_slug, old_course_id, new_course_id)
SELECT old_course.slug, mapping.new_slug, old_course.id, new_course.id
FROM (VALUES
  ('problem-solving-with-python', 'python-programming'),
  ('javascript-for-web', 'javascript-programming'),
  ('html-and-css', 'html-css-responsive-design'),
  ('responsive-web-design', 'html-css-responsive-design'),
  ('full-stack-web-development', 'full-stack-web-development-mern'),
  ('mern-stack-development', 'full-stack-web-development-mern'),
  ('android-development-with-kotlin', 'android-development'),
  ('android-development-with-java', 'android-development'),
  ('linear-algebra-and-probability', 'mathematics-for-machine-learning'),
  ('calculus-for-computing', 'mathematics-for-machine-learning'),
  ('deep-learning', 'neural-networks-and-deep-learning'),
  ('neural-networks', 'neural-networks-and-deep-learning'),
  ('generative-ai', 'generative-ai-and-llms'),
  ('large-language-models-llm', 'generative-ai-and-llms'),
  ('prompt-engineering', 'generative-ai-and-llms'),
  ('retrieval-augmented-generation-rag', 'llm-applications-rag-and-agents'),
  ('ai-agent-development', 'llm-applications-rag-and-agents'),
  ('python-for-data-science', 'python-for-data-science-and-ai'),
  ('python-for-ai', 'python-for-data-science-and-ai'),
  ('numpy-and-pandas', 'data-analysis-with-numpy-pandas'),
  ('exploratory-data-analysis', 'data-analysis-with-numpy-pandas'),
  ('data-mining', 'data-mining-and-predictive-analytics'),
  ('predictive-analytics', 'data-mining-and-predictive-analytics'),
  ('data-engineering', 'data-engineering-and-big-data'),
  ('big-data', 'data-engineering-and-big-data'),
  ('database-fundamentals', 'database-fundamentals-and-design'),
  ('database-design', 'database-fundamentals-and-design'),
  ('sql-for-data-analysis', 'sql'),
  ('mysql', 'mysql-and-postgresql'),
  ('postgresql', 'mysql-and-postgresql'),
  ('supabase-and-firebase', 'supabase-firebase-mobile-backend'),
  ('mobile-app-backend-development', 'supabase-firebase-mobile-backend'),
  ('database-administration', 'database-administration-and-performance'),
  ('query-optimization', 'database-administration-and-performance'),
  ('networking-fundamentals', 'networking-fundamentals-tcp-ip'),
  ('tcp-ip', 'networking-fundamentals-tcp-ip'),
  ('ccna-preparation', 'routing-switching-ccna'),
  ('routing-and-switching', 'routing-switching-ccna'),
  ('aws-cloud-practitioner-preparation', 'aws-fundamentals'),
  ('serverless-computing', 'serverless-and-edge-computing'),
  ('cloudflare', 'serverless-and-edge-computing'),
  ('ethical-hacking-fundamentals', 'ethical-hacking-and-penetration-testing'),
  ('penetration-testing', 'ethical-hacking-and-penetration-testing'),
  ('linux-for-cybersecurity', 'linux-command-line-and-bash'),
  ('ci-cd', 'ci-cd-with-github-actions'),
  ('github-actions', 'ci-cd-with-github-actions'),
  ('software-testing', 'software-testing-and-automation'),
  ('test-automation-with-selenium-playwright', 'software-testing-and-automation'),
  ('digital-logic-and-computer-organization', 'digital-logic-and-computer-architecture'),
  ('computer-architecture', 'digital-logic-and-computer-architecture'),
  ('distributed-systems', 'parallel-and-distributed-systems'),
  ('parallel-computing', 'parallel-and-distributed-systems'),
  ('ui-ux-fundamentals', 'ui-ux-design-with-figma'),
  ('figma', 'ui-ux-design-with-figma'),
  ('2d-game-development', 'game-development-fundamentals'),
  ('3d-game-development', 'game-development-fundamentals'),
  ('blockchain-fundamentals', 'blockchain-and-smart-contracts'),
  ('solidity', 'blockchain-and-smart-contracts'),
  ('embedded-systems', 'embedded-systems-and-arduino'),
  ('arduino', 'embedded-systems-and-arduino')
) AS mapping(old_slug, new_slug)
JOIN public.asikon_platform_courses old_course ON old_course.slug = mapping.old_slug
JOIN public.asikon_platform_courses new_course ON new_course.slug = mapping.new_slug
ON CONFLICT (old_slug) DO UPDATE
SET new_slug = excluded.new_slug,
    old_course_id = excluded.old_course_id,
    new_course_id = excluded.new_course_id;

UPDATE public.asikon_platform_courses old_course
SET status = 'archived',
    archived_at = COALESCE(old_course.archived_at, now()),
    updated_at = now()
FROM public.asikon_course_slug_redirects redirect
WHERE old_course.slug = redirect.old_slug
  AND old_course.status <> 'archived';

-- Move learner rows when the target course has no row for that learner.
-- If multiple legacy courses merge into one target, move only the strongest
-- enrollment / earliest unique engagement row; retain every other legacy row.
DO $$
DECLARE
  v_moved integer := 0;
  v_retained integer := 0;
BEGIN
  WITH candidates AS (
    SELECT
      e.id,
      target_course.id AS target_course_id,
      row_number() OVER (
        PARTITION BY e.user_id, target_course.id
        ORDER BY (e.status = 'completed') DESC,
                 e.progress_percent DESC,
                 e.updated_at DESC,
                 e.created_at ASC,
                 e.id
      ) AS merge_rank
    FROM public.asikon_course_enrollments e
    JOIN public.asikon_platform_courses old_course ON old_course.id = e.course_id
    JOIN public.asikon_course_slug_redirects redirect ON redirect.old_slug = old_course.slug
    JOIN public.asikon_platform_courses target_course ON target_course.slug = redirect.new_slug
    WHERE NOT EXISTS (
      SELECT 1
      FROM public.asikon_course_enrollments existing
      WHERE existing.user_id = e.user_id
        AND existing.course_id = target_course.id
    )
  ),
  movable AS (
    SELECT id, target_course_id FROM candidates WHERE merge_rank = 1
  )
  UPDATE public.asikon_course_enrollments e
  SET course_id = movable.target_course_id,
      updated_at = now()
  FROM movable
  WHERE e.id = movable.id;
  GET DIAGNOSTICS v_moved = ROW_COUNT;

  SELECT count(*)::integer INTO v_retained
  FROM public.asikon_course_enrollments e
  JOIN public.asikon_platform_courses old_course ON old_course.id = e.course_id
  JOIN public.asikon_course_slug_redirects redirect ON redirect.old_slug = old_course.slug;
  RAISE NOTICE 'Course Catalog v2 enrollments moved: %, legacy rows retained to preserve uniqueness/data: %',
    v_moved, v_retained;
END
$$;

DO $$
DECLARE
  v_moved integer := 0;
  v_retained integer := 0;
BEGIN
  WITH candidates AS (
    SELECT
      e.user_id,
      e.course_id AS old_course_id,
      e.event_type,
      target_course.id AS target_course_id,
      row_number() OVER (
        PARTITION BY e.user_id, target_course.id, e.event_type
        ORDER BY e.created_at ASC, e.course_id
      ) AS merge_rank
    FROM private.asikon_course_engagement e
    JOIN public.asikon_platform_courses old_course ON old_course.id = e.course_id
    JOIN public.asikon_course_slug_redirects redirect ON redirect.old_slug = old_course.slug
    JOIN public.asikon_platform_courses target_course ON target_course.slug = redirect.new_slug
    WHERE NOT EXISTS (
      SELECT 1
      FROM private.asikon_course_engagement existing
      WHERE existing.user_id = e.user_id
        AND existing.course_id = target_course.id
        AND existing.event_type = e.event_type
    )
  ),
  movable AS (
    SELECT user_id, old_course_id, event_type, target_course_id
    FROM candidates
    WHERE merge_rank = 1
  )
  UPDATE private.asikon_course_engagement e
  SET course_id = movable.target_course_id
  FROM movable
  WHERE e.user_id = movable.user_id
    AND e.course_id = movable.old_course_id
    AND e.event_type = movable.event_type;
  GET DIAGNOSTICS v_moved = ROW_COUNT;

  SELECT count(*)::integer INTO v_retained
  FROM private.asikon_course_engagement e
  JOIN public.asikon_platform_courses old_course ON old_course.id = e.course_id
  JOIN public.asikon_course_slug_redirects redirect ON redirect.old_slug = old_course.slug;
  RAISE NOTICE 'Course Catalog v2 engagement rows moved: %, legacy rows retained to preserve uniqueness/data: %',
    v_moved, v_retained;
END
$$;

-- Reconcile public counters after moving learner rows (the original triggers
-- count inserts/status changes, not course_id-only moves).
INSERT INTO public.asikon_course_catalog_stats (course_id, unique_clickers, learner_count)
SELECT
  c.id,
  (SELECT count(*)::bigint FROM private.asikon_course_engagement e
   WHERE e.course_id = c.id AND e.event_type = 'course_open'),
  (SELECT count(*)::bigint FROM public.asikon_course_enrollments e
   WHERE e.course_id = c.id AND e.status <> 'cancelled')
FROM public.asikon_platform_courses c
WHERE c.visibility = 'public' AND c.status IN ('planned','published')
ON CONFLICT (course_id) DO UPDATE
SET unique_clickers = excluded.unique_clickers,
    learner_count = excluded.learner_count,
    updated_at = now();

-- 5) Add resource-sheet metadata without changing existing resource rows.
ALTER TABLE public.asikon_learning_resources
  ADD COLUMN IF NOT EXISTS price_amount numeric(12,2),
  ADD COLUMN IF NOT EXISTS price_currency char(3),
  ADD COLUMN IF NOT EXISTS price_note text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'core',
  ADD COLUMN IF NOT EXISTS roadmap_order integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS quality_score smallint,
  ADD COLUMN IF NOT EXISTS external_key text;

DO $constraints$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'asikon_learning_resources_role_check'
      AND conrelid = 'public.asikon_learning_resources'::regclass
  ) THEN
    ALTER TABLE public.asikon_learning_resources
      ADD CONSTRAINT asikon_learning_resources_role_check
      CHECK (role IN ('core','supplementary','practice','reference'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'asikon_learning_resources_quality_score_check'
      AND conrelid = 'public.asikon_learning_resources'::regclass
  ) THEN
    ALTER TABLE public.asikon_learning_resources
      ADD CONSTRAINT asikon_learning_resources_quality_score_check
      CHECK (quality_score IS NULL OR quality_score BETWEEN 1 AND 5);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'asikon_learning_resources_price_amount_check'
      AND conrelid = 'public.asikon_learning_resources'::regclass
  ) THEN
    ALTER TABLE public.asikon_learning_resources
      ADD CONSTRAINT asikon_learning_resources_price_amount_check
      CHECK (price_amount IS NULL OR price_amount >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'asikon_learning_resources_free_no_price_check'
      AND conrelid = 'public.asikon_learning_resources'::regclass
  ) THEN
    ALTER TABLE public.asikon_learning_resources
      ADD CONSTRAINT asikon_learning_resources_free_no_price_check
      CHECK (access_model <> 'free' OR (price_amount IS NULL AND price_currency IS NULL));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'asikon_learning_resources_paid_price_currency_check'
      AND conrelid = 'public.asikon_learning_resources'::regclass
  ) THEN
    ALTER TABLE public.asikon_learning_resources
      ADD CONSTRAINT asikon_learning_resources_paid_price_currency_check
      CHECK (price_amount IS NULL OR (access_model = 'paid' AND price_currency IS NOT NULL));
  END IF;
END
$constraints$;

CREATE UNIQUE INDEX IF NOT EXISTS asikon_learning_resources_external_key_uidx
  ON public.asikon_learning_resources (external_key);

COMMENT ON COLUMN public.asikon_learning_resources.price_amount IS
  'Resource price in price_currency major units; null when no listed price is available.';
COMMENT ON COLUMN public.asikon_learning_resources.price_currency IS
  'ISO 4217 currency code for price_amount.';
COMMENT ON COLUMN public.asikon_learning_resources.price_note IS
  'Human-readable pricing details or price-not-listed note from the resource sheet.';
COMMENT ON COLUMN public.asikon_learning_resources.role IS
  'Learning path role: core, supplementary, practice or reference.';
COMMENT ON COLUMN public.asikon_learning_resources.roadmap_order IS
  'Order in the course learning path; lower numbers appear first.';
COMMENT ON COLUMN public.asikon_learning_resources.quality_score IS
  'Editorial resource quality score from 1 (lowest) to 5 (highest).';
COMMENT ON COLUMN public.asikon_learning_resources.external_key IS
  'Stable external identifier used for idempotent Google Sheet resource sync.';
