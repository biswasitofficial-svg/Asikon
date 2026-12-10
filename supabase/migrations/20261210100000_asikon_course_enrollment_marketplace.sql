-- Marketplace metadata and learner-owned enrollments.
-- Additive only: existing personal courses, learning history and profile data remain untouched.

ALTER TABLE public.asikon_platform_courses
  ADD COLUMN IF NOT EXISTS cover_image_url text,
  ADD COLUMN IF NOT EXISTS rating_average numeric(3,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rating_count integer NOT NULL DEFAULT 0;

DO $constraints$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'asikon_platform_courses_cover_image_url_check'
      AND conrelid = 'public.asikon_platform_courses'::regclass
  ) THEN
    ALTER TABLE public.asikon_platform_courses
      ADD CONSTRAINT asikon_platform_courses_cover_image_url_check
      CHECK (cover_image_url IS NULL OR cover_image_url ~ '^https?://');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'asikon_platform_courses_rating_average_check'
      AND conrelid = 'public.asikon_platform_courses'::regclass
  ) THEN
    ALTER TABLE public.asikon_platform_courses
      ADD CONSTRAINT asikon_platform_courses_rating_average_check
      CHECK (rating_average >= 0 AND rating_average <= 5);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'asikon_platform_courses_rating_count_check'
      AND conrelid = 'public.asikon_platform_courses'::regclass
  ) THEN
    ALTER TABLE public.asikon_platform_courses
      ADD CONSTRAINT asikon_platform_courses_rating_count_check
      CHECK (rating_count >= 0);
  END IF;
END
$constraints$;

COMMENT ON COLUMN public.asikon_platform_courses.cover_image_url IS
  'HTTPS course cover image URL; null uses the Asikon category artwork fallback.';
COMMENT ON COLUMN public.asikon_platform_courses.rating_average IS
  'Verified aggregate course rating from 0.00 to 5.00; zero count means unrated.';
COMMENT ON COLUMN public.asikon_platform_courses.rating_count IS
  'Number of verified ratings included in rating_average.';

CREATE TABLE IF NOT EXISTS public.asikon_course_enrollments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES public.asikon_platform_courses(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active','completed','cancelled')),
  progress_percent integer NOT NULL DEFAULT 0
    CHECK (progress_percent BETWEEN 0 AND 100),
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, course_id)
);

CREATE INDEX IF NOT EXISTS asikon_course_enrollments_user_created_idx
  ON public.asikon_course_enrollments(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS asikon_course_enrollments_course_status_idx
  ON public.asikon_course_enrollments(course_id, status);

ALTER TABLE public.asikon_course_enrollments ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.asikon_course_enrollments FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON TABLE public.asikon_course_enrollments TO authenticated;

DROP POLICY IF EXISTS asikon_course_enrollments_select_own ON public.asikon_course_enrollments;
CREATE POLICY asikon_course_enrollments_select_own
  ON public.asikon_course_enrollments
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS asikon_course_enrollments_insert_free_published ON public.asikon_course_enrollments;
CREATE POLICY asikon_course_enrollments_insert_free_published
  ON public.asikon_course_enrollments
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND status = 'active'
    AND progress_percent = 0
    AND EXISTS (
      SELECT 1
      FROM public.asikon_platform_courses AS course
      WHERE course.id = course_id
        AND course.status = 'published'
        AND course.visibility = 'public'
        AND CASE
          WHEN course.offer_active AND course.offer_price_paisa IS NOT NULL
            THEN course.offer_price_paisa
          ELSE course.regular_price_paisa
        END = 0
    )
  );

DROP POLICY IF EXISTS asikon_course_enrollments_update_own ON public.asikon_course_enrollments;
CREATE POLICY asikon_course_enrollments_update_own
  ON public.asikon_course_enrollments
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

