-- Additive, user-owned learning state for the course learning loop.
-- Existing enrollments, course catalog rows and learner records are preserved.
CREATE TABLE IF NOT EXISTS public.asikon_course_learning_states (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.asikon_profiles(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES public.asikon_platform_courses(id) ON DELETE RESTRICT,
  learner_level text NOT NULL DEFAULT 'beginner'
    CHECK (learner_level IN ('beginner','intermediate','advanced')),
  assessment_score integer CHECK (assessment_score IS NULL OR assessment_score BETWEEN 0 AND 100),
  roadmap jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(roadmap) = 'array'),
  daily_checklist jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(daily_checklist) = 'object'),
  checkin_history jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(checkin_history) = 'array'),
  next_day_plan jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(next_day_plan) = 'array'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, course_id)
);

CREATE INDEX IF NOT EXISTS asikon_course_learning_states_user_updated_idx
  ON public.asikon_course_learning_states (user_id, updated_at DESC);

ALTER TABLE public.asikon_course_learning_states ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.asikon_course_learning_states FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON public.asikon_course_learning_states TO authenticated;

DROP POLICY IF EXISTS asikon_course_learning_states_select_own ON public.asikon_course_learning_states;
CREATE POLICY asikon_course_learning_states_select_own
  ON public.asikon_course_learning_states FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS asikon_course_learning_states_insert_enrolled ON public.asikon_course_learning_states;
CREATE POLICY asikon_course_learning_states_insert_enrolled
  ON public.asikon_course_learning_states FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.asikon_course_enrollments e
      WHERE e.user_id = (SELECT auth.uid())
        AND e.course_id = asikon_course_learning_states.course_id
        AND e.status = 'active'
    )
  );

DROP POLICY IF EXISTS asikon_course_learning_states_update_enrolled ON public.asikon_course_learning_states;
CREATE POLICY asikon_course_learning_states_update_enrolled
  ON public.asikon_course_learning_states FOR UPDATE TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.asikon_course_enrollments e
      WHERE e.user_id = (SELECT auth.uid())
        AND e.course_id = asikon_course_learning_states.course_id
        AND e.status = 'active'
    )
  )
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.asikon_course_enrollments e
      WHERE e.user_id = (SELECT auth.uid())
        AND e.course_id = asikon_course_learning_states.course_id
        AND e.status = 'active'
    )
  );

COMMENT ON TABLE public.asikon_course_learning_states IS
  'Per-learner state for course level, roadmap, daily checklist and check-in continuity; accessible only to the enrolled owner.';
