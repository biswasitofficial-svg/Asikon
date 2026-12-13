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
  ('data-science-analytics', 'foundations', 'Foundations', 'ডেটা সায়েন্সের ভিত্তি'