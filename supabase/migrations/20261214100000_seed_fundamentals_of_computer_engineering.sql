-- Idempotently seed the Asikon pilot course so the Learning page can feature it.
-- Keep it planned until its reviewed curriculum/resources are published.
with category as (
  select id from public.asikon_course_categories
  where slug = 'academic-computer-science' and is_active
  limit 1
), course_owner as (
  select owner_id from public.asikon_platform_courses
  order by created_at asc
  limit 1
), inserted as (
  insert into public.asikon_platform_courses (
    slug, category_id, owner_id, level, language_mode, status, visibility,
    estimated_minutes, currency, regular_price_paisa, offer_active, sort_order
  )
  select
    'fundamentals-of-computer-engineering',
    category.id,
    course_owner.owner_id,
    'beginner',
    'both',
    'planned',
    'public',
    0,
    'BDT',
    0,
    false,
    0
  from category cross join course_owner
  on conflict (slug) do nothing
  returning id
)
insert into public.asikon_course_localizations (
  course_id, locale, title, summary, description, learning_outcomes, prerequisites
)
select
  course.id,
  localized.locale,
  localized.title,
  localized.summary,
  localized.description,
  '[]'::jsonb,
  '[]'::jsonb
from public.asikon_platform_courses course
cross join (
  values
    ('en', 'Fundamentals of Computer Engineering',
     'A bilingual first-year pilot course covering essential computer engineering concepts.',
     'The first Asikon pilot course. Its curriculum and learning resources are being prepared for teacher review.'),
    ('bn', 'কম্পিউটার ইঞ্জিনিয়ারিংয়ের মৌলিক বিষয়',
     'কম্পিউটার ইঞ্জিনিয়ারিংয়ের প্রয়োজনীয় বিষয় নিয়ে প্রথম বর্ষের দ্বিভাষিক পাইলট কোর্স।',
     'Asikon-এর প্রথম পাইলট কোর্স। কারিকুলাম ও শেখার রিসোর্স শিক্ষক পর্যালোচনার জন্য প্রস্তুত করা হচ্ছে।')
) as localized(locale, title, summary, description)
where course.slug = 'fundamentals-of-computer-engineering'
on conflict (course_id, locale) do nothing;
