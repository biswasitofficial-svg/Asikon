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
  ('data-science-analytics', 40, 'data-analysis-with-numpy-pandas', 'analysis', 'intermediate', 'Data Analysis with NumPy & Pandas (EDA)', 'NumPy ও Pandas দিয়ে ডেটা অ্যানালাইসিস (EDA)')