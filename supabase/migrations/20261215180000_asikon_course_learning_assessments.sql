-- Course-linked MCQ, oral viva, evidence, mastery and adaptive homework.
-- Additive only. Historical answers keep immutable snapshots when quiz/question/topic
-- content is removed; course deletion is restricted while learner evidence exists.

CREATE TABLE IF NOT EXISTS public.asikon_course_quizzes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.asikon_platform_courses(id) ON DELETE CASCADE,
  topic_id uuid REFERENCES public.asikon_course_topics(id) ON DELETE SET NULL,
  topic_title_snapshot text NOT NULL,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 180),
  duration_seconds integer NOT NULL DEFAULT 600 CHECK (duration_seconds BETWEEN 60 AND 7200),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, course_id)
);

CREATE TABLE IF NOT EXISTS public.asikon_course_quiz_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id uuid NOT NULL REFERENCES public.asikon_course_quizzes(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES public.asikon_platform_courses(id) ON DELETE CASCADE,
  topic_id uuid REFERENCES public.asikon_course_topics(id) ON DELETE SET NULL,
  topic_title_snapshot text NOT NULL,
  lesson_id uuid REFERENCES public.asikon_course_lessons(id) ON DELETE SET NULL,
  lesson_title_snapshot text NOT NULL DEFAULT '',
  prompt text NOT NULL CHECK (char_length(btrim(prompt)) BETWEEN 5 AND 3000),
  options jsonb NOT NULL,
  explanation text NOT NULL DEFAULT '' CHECK (char_length(explanation) <= 3000),
  points numeric(8,2) NOT NULL DEFAULT 1 CHECK (points > 0 AND points <= 100),
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (quiz_id, sort_order),
  CHECK (
    CASE WHEN jsonb_typeof(options) = 'array'
      THEN jsonb_array_length(options) BETWEEN 2 AND 6
      ELSE false
    END
  )
);

CREATE TABLE IF NOT EXISTS public.asikon_course_viva_prompts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.asikon_platform_courses(id) ON DELETE CASCADE,
  topic_id uuid REFERENCES public.asikon_course_topics(id) ON DELETE SET NULL,
  topic_title_snapshot text NOT NULL,
  learning_objective text NOT NULL CHECK (char_length(btrim(learning_objective)) BETWEEN 5 AND 1000),
  prompt_en text NOT NULL CHECK (char_length(btrim(prompt_en)) BETWEEN 5 AND 1500),
  prompt_bn text NOT NULL DEFAULT '' CHECK (char_length(prompt_bn) <= 1500),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.asikon_course_quiz_sessions (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES public.asikon_platform_courses(id) ON DELETE RESTRICT,
  topic_id uuid REFERENCES public.asikon_course_topics(id) ON DELETE SET NULL,
  topic_title_snapshot text NOT NULL,
  quiz_id uuid REFERENCES public.asikon_course_quizzes(id) ON DELETE SET NULL,
  quiz_id_snapshot uuid NOT NULL,
  quiz_title_snapshot text NOT NULL,
  question_manifest jsonb NOT NULL,
  total_points_snapshot numeric(10,2) NOT NULL CHECK (total_points_snapshot > 0),
  duration_seconds_snapshot integer NOT NULL CHECK (duration_seconds_snapshot BETWEEN 60 AND 7200),
  started_at timestamptz NOT NULL DEFAULT now(),
  deadline_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress','completed','expired')),
  score numeric(10,2),
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, id),
  CHECK (deadline_at > started_at),
  CHECK (
    CASE WHEN jsonb_typeof(question_manifest) = 'array'
      THEN jsonb_array_length(question_manifest) > 0
      ELSE false
    END
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS asikon_course_quiz_sessions_one_active
  ON public.asikon_course_quiz_sessions(user_id, quiz_id_snapshot)
  WHERE status = 'in_progress';

CREATE INDEX IF NOT EXISTS asikon_course_quiz_sessions_user_recent
  ON public.asikon_course_quiz_sessions(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.asikon_course_quiz_drafts (
  session_id uuid NOT NULL,
  user_id uuid NOT NULL,
  question_id_snapshot uuid NOT NULL,
  selected_option text NOT NULL CHECK (char_length(selected_option) BETWEEN 1 AND 24),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (session_id, question_id_snapshot),
  FOREIGN KEY (user_id, session_id)
    REFERENCES public.asikon_course_quiz_sessions(user_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.asikon_course_quiz_answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL,
  user_id uuid NOT NULL,
  course_id uuid NOT NULL REFERENCES public.asikon_platform_courses(id) ON DELETE RESTRICT,
  topic_id uuid REFERENCES public.asikon_course_topics(id) ON DELETE SET NULL,
  topic_title_snapshot text NOT NULL,
  quiz_id_snapshot uuid NOT NULL,
  question_id uuid REFERENCES public.asikon_course_quiz_questions(id) ON DELETE SET NULL,
  question_id_snapshot uuid NOT NULL,
  question_prompt_snapshot text NOT NULL,
  options_snapshot jsonb NOT NULL,
  selected_option text NOT NULL,
  is_correct boolean NOT NULL,
  points_awarded numeric(10,2) NOT NULL CHECK (points_awarded >= 0),
  points_possible numeric(10,2) NOT NULL CHECK (points_possible > 0),
  submitted_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (session_id, question_id_snapshot),
  FOREIGN KEY (user_id, session_id)
    REFERENCES public.asikon_course_quiz_sessions(user_id, id) ON DELETE RESTRICT,
  CHECK (points_awarded <= points_possible)
);

CREATE INDEX IF NOT EXISTS asikon_course_quiz_answers_user_topic
  ON public.asikon_course_quiz_answers(user_id, course_id, topic_id, submitted_at DESC);

CREATE TABLE IF NOT EXISTS public.asikon_course_viva_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES public.asikon_platform_courses(id) ON DELETE RESTRICT,
  topic_id uuid REFERENCES public.asikon_course_topics(id) ON DELETE SET NULL,
  topic_title_snapshot text NOT NULL,
  prompt_id uuid REFERENCES public.asikon_course_viva_prompts(id) ON DELETE SET NULL,
  prompt_snapshot text NOT NULL,
  learning_objective_snapshot text NOT NULL,
  transcript text NOT NULL CHECK (char_length(btrim(transcript)) BETWEEN 1 AND 3000),
  language text NOT NULL CHECK (language IN ('en','bn')),
  transcript_source text NOT NULL CHECK (transcript_source IN ('web_speech_api','android_speech_recognizer','manual')),
  transcript_confirmed boolean NOT NULL CHECK (transcript_confirmed),
  confidence smallint CHECK (confidence BETWEEN 1 AND 5),
  outcome text NOT NULL CHECK (outcome IN ('correct','partial','incorrect','uncertain')),
  score numeric(5,2) CHECK (score BETWEEN 0 AND 100),
  matched_terms jsonb NOT NULL DEFAULT '[]'::jsonb,
  missed_terms jsonb NOT NULL DEFAULT '[]'::jsonb,
  feedback text NOT NULL CHECK (char_length(feedback) BETWEEN 1 AND 3000),
  evaluation_mode text NOT NULL DEFAULT 'assisted_demo_rubric'
    CHECK (evaluation_mode = 'assisted_demo_rubric'),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, request_id),
  UNIQUE (user_id, id)
);

CREATE INDEX IF NOT EXISTS asikon_course_viva_attempts_user_topic
  ON public.asikon_course_viva_attempts(user_id, course_id, topic_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.asikon_course_homework (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES public.asikon_platform_courses(id) ON DELETE RESTRICT,
  topic_id uuid REFERENCES public.asikon_course_topics(id) ON DELETE SET NULL,
  topic_title_snapshot text NOT NULL,
  source_viva_attempt_id uuid NOT NULL
    REFERENCES public.asikon_course_viva_attempts(id) ON DELETE RESTRICT,
  source_key text NOT NULL,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 180),
  reason text NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 1 AND 1200),
  expected_outcome text NOT NULL CHECK (char_length(btrim(expected_outcome)) BETWEEN 1 AND 1200),
  minutes integer NOT NULL CHECK (minutes BETWEEN 5 AND 180),
  due_date date NOT NULL,
  status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','completed','superseded')),
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  UNIQUE (user_id, source_key),
  UNIQUE (user_id, id)
);

CREATE INDEX IF NOT EXISTS asikon_course_homework_user_due
  ON public.asikon_course_homework(user_id, due_date, status);

CREATE TABLE IF NOT EXISTS asikon_private.asikon_course_quiz_answer_keys (
  question_id uuid PRIMARY KEY
    REFERENCES public.asikon_course_quiz_questions(id) ON DELETE CASCADE,
  correct_option text NOT NULL CHECK (char_length(correct_option) BETWEEN 1 AND 24),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS asikon_private.asikon_course_quiz_session_keys (
  session_id uuid NOT NULL
    REFERENCES public.asikon_course_quiz_sessions(id) ON DELETE CASCADE,
  question_id_snapshot uuid NOT NULL,
  correct_option text NOT NULL,
  points numeric(10,2) NOT NULL CHECK (points > 0),
  PRIMARY KEY (session_id, question_id_snapshot)
);

CREATE TABLE IF NOT EXISTS asikon_private.asikon_course_viva_rubrics (
  prompt_id uuid PRIMARY KEY
    REFERENCES public.asikon_course_viva_prompts(id) ON DELETE CASCADE,
  required_terms text[] NOT NULL CHECK (cardinality(required_terms) >= 1),
  partial_terms text[] NOT NULL DEFAULT '{}',
  min_transcript_chars integer NOT NULL DEFAULT 15 CHECK (min_transcript_chars BETWEEN 5 AND 100),
  feedback_correct_en text NOT NULL,
  feedback_correct_bn text NOT NULL,
  feedback_partial_en text NOT NULL,
  feedback_partial_bn text NOT NULL,
  feedback_incorrect_en text NOT NULL,
  feedback_incorrect_bn text NOT NULL,
  feedback_uncertain_en text NOT NULL,
  feedback_uncertain_bn text NOT NULL
);

REVOKE ALL ON TABLE
  asikon_private.asikon_course_quiz_answer_keys,
  asikon_private.asikon_course_quiz_session_keys,
  asikon_private.asikon_course_viva_rubrics
FROM PUBLIC, anon, authenticated;

-- Validate that every authored question belongs to the quiz's course and topic.
CREATE OR REPLACE FUNCTION asikon_private.validate_course_quiz_question()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_course uuid;
  v_option_count integer;
  v_unique_count integer;
BEGIN
  SELECT q.course_id INTO v_course
  FROM public.asikon_course_quizzes q
  WHERE q.id = NEW.quiz_id;

  IF v_course IS NULL OR v_course <> NEW.course_id THEN
    RAISE EXCEPTION 'Quiz question must belong to its quiz course';
  END IF;

  IF NEW.topic_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.asikon_course_topics t
    WHERE t.id = NEW.topic_id AND t.course_id = NEW.course_id
  ) THEN
    RAISE EXCEPTION 'Every active MCQ must belong to a course topic';
  END IF;

  IF NEW.lesson_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.asikon_course_lessons l
    WHERE l.id = NEW.lesson_id AND l.course_id = NEW.course_id AND l.topic_id = NEW.topic_id
  ) THEN
    RAISE EXCEPTION 'MCQ lesson must belong to the same course topic';
  END IF;

  SELECT count(*)::integer, count(DISTINCT item->>'id')::integer
  INTO v_option_count, v_unique_count
  FROM jsonb_array_elements(NEW.options) item
  WHERE jsonb_typeof(item) = 'object'
    AND nullif(btrim(item->>'id'), '') IS NOT NULL
    AND nullif(btrim(item->>'text'), '') IS NOT NULL;

  IF v_option_count <> jsonb_array_length(NEW.options)
     OR v_unique_count <> v_option_count THEN
    RAISE EXCEPTION 'MCQ options must have unique non-empty ids and text';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION asikon_private.validate_course_quiz_parent()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.topic_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.asikon_course_topics t
    WHERE t.id = NEW.topic_id AND t.course_id = NEW.course_id
  ) THEN
    RAISE EXCEPTION 'Quiz must belong to a topic in its course';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION asikon_private.validate_course_viva_parent()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.topic_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.asikon_course_topics t
    WHERE t.id = NEW.topic_id AND t.course_id = NEW.course_id
  ) THEN
    RAISE EXCEPTION 'Voice viva must evaluate a topic in its course';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS asikon_course_quiz_question_validate ON public.asikon_course_quiz_questions;
CREATE TRIGGER asikon_course_quiz_question_validate
BEFORE INSERT OR UPDATE ON public.asikon_course_quiz_questions
FOR EACH ROW EXECUTE FUNCTION asikon_private.validate_course_quiz_question();

DROP TRIGGER IF EXISTS asikon_course_quiz_parent_validate ON public.asikon_course_quizzes;
CREATE TRIGGER asikon_course_quiz_parent_validate
BEFORE INSERT OR UPDATE OF course_id, topic_id ON public.asikon_course_quizzes
FOR EACH ROW EXECUTE FUNCTION asikon_private.validate_course_quiz_parent();

DROP TRIGGER IF EXISTS asikon_course_viva_parent_validate ON public.asikon_course_viva_prompts;
CREATE TRIGGER asikon_course_viva_parent_validate
BEFORE INSERT OR UPDATE OF course_id, topic_id ON public.asikon_course_viva_prompts
FOR EACH ROW EXECUTE FUNCTION asikon_private.validate_course_viva_parent();

CREATE OR REPLACE FUNCTION asikon_private.validate_course_quiz_answer_key()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.asikon_course_quiz_questions q,
         jsonb_array_elements(q.options) option
    WHERE q.id = NEW.question_id
      AND option->>'id' = NEW.correct_option
  ) THEN
    RAISE EXCEPTION 'Correct option must match one of the authored MCQ options';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS asikon_course_quiz_answer_key_validate ON asikon_private.asikon_course_quiz_answer_keys;
CREATE TRIGGER asikon_course_quiz_answer_key_validate
BEFORE INSERT OR UPDATE ON asikon_private.asikon_course_quiz_answer_keys
FOR EACH ROW EXECUTE FUNCTION asikon_private.validate_course_quiz_answer_key();

-- A course cannot be published until every topic has lessons, a two-question
-- published MCQ quiz and a published oral viva prompt.
CREATE OR REPLACE FUNCTION asikon_private.course_has_complete_learning_content(p_course uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    EXISTS (SELECT 1 FROM public.asikon_course_modules m WHERE m.course_id = p_course)
    AND EXISTS (SELECT 1 FROM public.asikon_course_topics t WHERE t.course_id = p_course)
    AND NOT EXISTS (
      SELECT 1
      FROM public.asikon_course_topics t
      WHERE t.course_id = p_course
        AND (
          NOT EXISTS (
            SELECT 1 FROM public.asikon_course_lessons l
            WHERE l.course_id = p_course AND l.topic_id = t.id
          )
          OR NOT EXISTS (
            SELECT 1
            FROM public.asikon_course_quizzes q
            JOIN public.asikon_course_quiz_questions qq ON qq.quiz_id = q.id
            WHERE q.course_id = p_course AND q.topic_id = t.id
              AND q.status = 'published'
            GROUP BY q.id
            HAVING count(qq.id) >= 2
          )
          OR NOT EXISTS (
            SELECT 1 FROM public.asikon_course_viva_prompts v
            WHERE v.course_id = p_course AND v.topic_id = t.id AND v.status = 'published'
          )
        )
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.asikon_course_lessons l
      WHERE l.course_id = p_course
        AND NOT EXISTS (
          SELECT 1 FROM public.asikon_course_lesson_localizations ll
          WHERE ll.lesson_id = l.id
            AND (char_length(btrim(ll.content)) >= 20 OR char_length(btrim(ll.instructions)) >= 20)
        )
    );
$$;

CREATE OR REPLACE FUNCTION asikon_private.validate_course_publication()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.status = 'published'
     AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'published')
     AND NOT asikon_private.course_has_complete_learning_content(NEW.id) THEN
    RAISE EXCEPTION 'Course publication blocked: every topic needs lesson content, a published quiz with at least two MCQs, and a published voice viva';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS asikon_course_publication_guard ON public.asikon_platform_courses;
CREATE TRIGGER asikon_course_publication_guard
BEFORE INSERT OR UPDATE OF status ON public.asikon_platform_courses
FOR EACH ROW EXECUTE FUNCTION asikon_private.validate_course_publication();

-- Published curriculum is immutable until the course is archived. Historical
-- quiz/viva snapshots remain available when archived content is later removed.
CREATE OR REPLACE FUNCTION asikon_private.guard_published_course_content()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_course_id uuid;
BEGIN
  IF TG_TABLE_NAME IN (
    'asikon_course_modules','asikon_course_topics','asikon_course_lessons',
    'asikon_course_quizzes','asikon_course_quiz_questions','asikon_course_viva_prompts'
  ) THEN
    v_course_id := OLD.course_id;
  END IF;

  IF v_course_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.asikon_platform_courses c
    WHERE c.id = v_course_id AND c.status = 'published'
  ) THEN
    RAISE EXCEPTION 'Archive the course before changing or deleting its published curriculum';
  END IF;

  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS asikon_course_modules_published_guard ON public.asikon_course_modules;
CREATE TRIGGER asikon_course_modules_published_guard
BEFORE UPDATE OR DELETE ON public.asikon_course_modules
FOR EACH ROW EXECUTE FUNCTION asikon_private.guard_published_course_content();

DROP TRIGGER IF EXISTS asikon_course_topics_published_guard ON public.asikon_course_topics;
CREATE TRIGGER asikon_course_topics_published_guard
BEFORE UPDATE OR DELETE ON public.asikon_course_topics
FOR EACH ROW EXECUTE FUNCTION asikon_private.guard_published_course_content();

DROP TRIGGER IF EXISTS asikon_course_lessons_published_guard ON public.asikon_course_lessons;
CREATE TRIGGER asikon_course_lessons_published_guard
BEFORE UPDATE OR DELETE ON public.asikon_course_lessons
FOR EACH ROW EXECUTE FUNCTION asikon_private.guard_published_course_content();

DROP TRIGGER IF EXISTS asikon_course_quizzes_published_guard ON public.asikon_course_quizzes;
CREATE TRIGGER asikon_course_quizzes_published_guard
BEFORE UPDATE OR DELETE ON public.asikon_course_quizzes
FOR EACH ROW EXECUTE FUNCTION asikon_private.guard_published_course_content();

DROP TRIGGER IF EXISTS asikon_course_quiz_questions_published_guard ON public.asikon_course_quiz_questions;
CREATE TRIGGER asikon_course_quiz_questions_published_guard
BEFORE UPDATE OR DELETE ON public.asikon_course_quiz_questions
FOR EACH ROW EXECUTE FUNCTION asikon_private.guard_published_course_content();

DROP TRIGGER IF EXISTS asikon_course_viva_prompts_published_guard ON public.asikon_course_viva_prompts;
CREATE TRIGGER asikon_course_viva_prompts_published_guard
BEFORE UPDATE OR DELETE ON public.asikon_course_viva_prompts
FOR EACH ROW EXECUTE FUNCTION asikon_private.guard_published_course_content();

-- Student-facing assessment content is readable only after enrollment.
ALTER TABLE public.asikon_course_quizzes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.asikon_course_quiz_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.asikon_course_viva_prompts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.asikon_course_quiz_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.asikon_course_quiz_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.asikon_course_quiz_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.asikon_course_viva_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.asikon_course_homework ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE
  public.asikon_course_quizzes,
  public.asikon_course_quiz_questions,
  public.asikon_course_viva_prompts,
  public.asikon_course_quiz_sessions,
  public.asikon_course_quiz_drafts,
  public.asikon_course_quiz_answers,
  public.asikon_course_viva_attempts,
  public.asikon_course_homework
FROM PUBLIC, anon, authenticated;

GRANT SELECT ON TABLE
  public.asikon_course_quizzes,
  public.asikon_course_quiz_questions,
  public.asikon_course_viva_prompts,
  public.asikon_course_quiz_sessions,
  public.asikon_course_quiz_drafts,
  public.asikon_course_quiz_answers,
  public.asikon_course_viva_attempts,
  public.asikon_course_homework
TO authenticated;

CREATE POLICY asikon_course_quizzes_student_read
ON public.asikon_course_quizzes FOR SELECT TO authenticated
USING (
  (status = 'published' AND EXISTS (
    SELECT 1 FROM public.asikon_course_enrollments e
    WHERE e.user_id = (SELECT auth.uid())
      AND e.course_id = course_id AND e.status = 'active'
  ))
  OR public.asikon_has_platform_role('admin')
  OR public.asikon_can_manage_course(course_id)
);

CREATE POLICY asikon_course_quizzes_manager_manage
ON public.asikon_course_quizzes FOR ALL TO authenticated
USING (public.asikon_has_platform_role('admin') OR public.asikon_can_edit_course(course_id))
WITH CHECK (public.asikon_has_platform_role('admin') OR public.asikon_can_edit_course(course_id));

CREATE POLICY asikon_course_quiz_questions_student_read
ON public.asikon_course_quiz_questions FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.asikon_course_quizzes q
    WHERE q.id = quiz_id AND q.status = 'published'
      AND (
        EXISTS (
          SELECT 1 FROM public.asikon_course_enrollments e
          WHERE e.user_id = (SELECT auth.uid())
            AND e.course_id = q.course_id AND e.status = 'active'
        )
        OR public.asikon_has_platform_role('admin')
        OR public.asikon_can_manage_course(q.course_id)
      )
  )
);

CREATE POLICY asikon_course_quiz_questions_manager_manage
ON public.asikon_course_quiz_questions FOR ALL TO authenticated
USING (public.asikon_has_platform_role('admin') OR public.asikon_can_edit_course(course_id))
WITH CHECK (public.asikon_has_platform_role('admin') OR public.asikon_can_edit_course(course_id));

CREATE POLICY asikon_course_viva_prompts_student_read
ON public.asikon_course_viva_prompts FOR SELECT TO authenticated
USING (
  (status = 'published' AND EXISTS (
    SELECT 1 FROM public.asikon_course_enrollments e
    WHERE e.user_id = (SELECT auth.uid())
      AND e.course_id = course_id AND e.status = 'active'
  ))
  OR public.asikon_has_platform_role('admin')
  OR public.asikon_can_manage_course(course_id)
);

CREATE POLICY asikon_course_viva_prompts_manager_manage
ON public.asikon_course_viva_prompts FOR ALL TO authenticated
USING (public.asikon_has_platform_role('admin') OR public.asikon_can_edit_course(course_id))
WITH CHECK (public.asikon_has_platform_role('admin') OR public.asikon_can_edit_course(course_id));

CREATE POLICY asikon_course_quiz_sessions_read_own
ON public.asikon_course_quiz_sessions FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()));

CREATE POLICY asikon_course_quiz_drafts_read_own
ON public.asikon_course_quiz_drafts FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()));

CREATE POLICY asikon_course_quiz_answers_read_own
ON public.asikon_course_quiz_answers FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()));

CREATE POLICY asikon_course_viva_attempts_read_own
ON public.asikon_course_viva_attempts FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()));

CREATE POLICY asikon_course_homework_read_own
ON public.asikon_course_homework FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()));

CREATE OR REPLACE FUNCTION public.asikon_course_quiz_start(p_request uuid, p_quiz uuid)
RETURNS public.asikon_course_quiz_sessions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_quiz public.asikon_course_quizzes%ROWTYPE;
  v_session public.asikon_course_quiz_sessions%ROWTYPE;
  v_manifest jsonb;
  v_total numeric(10,2);
  v_count integer;
  v_key_count integer;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF p_request IS NULL OR p_quiz IS NULL THEN RAISE EXCEPTION 'Quiz request is incomplete'; END IF;

  SELECT q.* INTO v_quiz
  FROM public.asikon_course_quizzes q
  JOIN public.asikon_platform_courses c ON c.id = q.course_id
  WHERE q.id = p_quiz AND q.status = 'published'
    AND c.status = 'published' AND c.visibility = 'public'
    AND CASE WHEN c.offer_active AND c.offer_price_paisa IS NOT NULL
      THEN c.offer_price_paisa ELSE c.regular_price_paisa END = 0;

  IF NOT FOUND THEN RAISE EXCEPTION 'Quiz unavailable'; END IF;

  IF NOT public.asikon_has_platform_role('admin') AND NOT EXISTS (
    SELECT 1 FROM public.asikon_course_enrollments e
    WHERE e.user_id = v_user AND e.course_id = v_quiz.course_id AND e.status = 'active'
  ) THEN
    RAISE EXCEPTION 'Active course enrollment required';
  END IF;

  SELECT s.* INTO v_session
  FROM public.asikon_course_quiz_sessions s
  WHERE s.id = p_request;

  IF FOUND THEN
    IF v_session.user_id <> v_user OR v_session.quiz_id_snapshot <> p_quiz THEN
      RAISE EXCEPTION 'Quiz request conflict';
    END IF;
    RETURN v_session;
  END IF;

  UPDATE public.asikon_course_quiz_sessions
  SET status = 'expired', completed_at = COALESCE(completed_at, now())
  WHERE user_id = v_user AND quiz_id_snapshot = p_quiz
    AND status = 'in_progress' AND deadline_at <= now();

  SELECT s.* INTO v_session
  FROM public.asikon_course_quiz_sessions s
  WHERE s.user_id = v_user AND s.quiz_id_snapshot = p_quiz
    AND s.status = 'in_progress' AND s.deadline_at > now()
  ORDER BY s.started_at DESC
  LIMIT 1
  FOR UPDATE;

  IF FOUND THEN RETURN v_session; END IF;

  SELECT
    jsonb_agg(jsonb_build_object(
      'id', q.id::text,
      'prompt', q.prompt,
      'options', q.options,
      'explanation', q.explanation,
      'points', q.points,
      'sort_order', q.sort_order
    ) ORDER BY q.sort_order, q.id),
    COALESCE(sum(q.points),0),
    count(*)::integer
  INTO v_manifest, v_total, v_count
  FROM public.asikon_course_quiz_questions q
  JOIN asikon_private.asikon_course_quiz_answer_keys k ON k.question_id = q.id
  WHERE q.quiz_id = p_quiz;

  SELECT count(*)::integer INTO v_key_count
  FROM public.asikon_course_quiz_questions q
  JOIN asikon_private.asikon_course_quiz_answer_keys k ON k.question_id = q.id
  WHERE q.quiz_id = p_quiz;

  IF v_count < 2 OR v_key_count <> v_count OR v_total <= 0 THEN
    RAISE EXCEPTION 'Quiz requires at least two complete MCQs with answer keys';
  END IF;

  INSERT INTO public.asikon_course_quiz_sessions (
    id,user_id,course_id,topic_id,topic_title_snapshot,quiz_id,quiz_id_snapshot,
    quiz_title_snapshot,question_manifest,total_points_snapshot,duration_seconds_snapshot,
    started_at,deadline_at,status
  )
  VALUES (
    p_request,v_user,v_quiz.course_id,v_quiz.topic_id,v_quiz.topic_title_snapshot,
    p_quiz,p_quiz,v_quiz.title,v_manifest,v_total,v_quiz.duration_seconds,
    now(),now()+make_interval(secs=>v_quiz.duration_seconds),'in_progress'
  )
  RETURNING * INTO v_session;

  INSERT INTO asikon_private.asikon_course_quiz_session_keys (
    session_id,question_id_snapshot,correct_option,points
  )
  SELECT p_request,q.id,k.correct_option,q.points
  FROM public.asikon_course_quiz_questions q
  JOIN asikon_private.asikon_course_quiz_answer_keys k ON k.question_id = q.id
  WHERE q.quiz_id = p_quiz;

  RETURN v_session;
END;
$$;

CREATE OR REPLACE FUNCTION public.asikon_course_quiz_save_draft(
  p_session uuid, p_question uuid, p_answer text
)
RETURNS public.asikon_course_quiz_drafts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_session public.asikon_course_quiz_sessions%ROWTYPE;
  v_question jsonb;
  v_draft public.asikon_course_quiz_drafts%ROWTYPE;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF p_answer IS NULL OR char_length(btrim(p_answer)) NOT BETWEEN 1 AND 24 THEN
    RAISE EXCEPTION 'Choose a valid option';
  END IF;

  SELECT s.* INTO v_session
  FROM public.asikon_course_quiz_sessions s
  WHERE s.id = p_session AND s.user_id = v_user
  FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'Quiz session unavailable'; END IF;
  IF v_session.status <> 'in_progress' OR now() >= v_session.deadline_at THEN
    RAISE EXCEPTION 'Quiz deadline has passed';
  END IF;

  SELECT item INTO v_question
  FROM jsonb_array_elements(v_session.question_manifest) item
  WHERE item->>'id' = p_question::text;

  IF v_question IS NULL THEN RAISE EXCEPTION 'Question is not part of this quiz'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_question->'options') option
    WHERE option->>'id' = p_answer
  ) THEN RAISE EXCEPTION 'Choose one of the listed options'; END IF;

  INSERT INTO public.asikon_course_quiz_drafts(session_id,user_id,question_id_snapshot,selected_option)
  VALUES (p_session,v_user,p_question,p_answer)
  ON CONFLICT (session_id,question_id_snapshot)
  DO UPDATE SET selected_option=EXCLUDED.selected_option,updated_at=now()
  RETURNING * INTO v_draft;

  RETURN v_draft;
END;
$$;

CREATE OR REPLACE FUNCTION public.asikon_course_quiz_submit_answer(
  p_session uuid, p_question uuid, p_answer text
)
RETURNS public.asikon_course_quiz_answers
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_session public.asikon_course_quiz_sessions%ROWTYPE;
  v_question jsonb;
  v_correct text;
  v_points numeric(10,2);
  v_answer public.asikon_course_quiz_answers%ROWTYPE;
  v_is_correct boolean;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF p_answer IS NULL OR char_length(btrim(p_answer)) NOT BETWEEN 1 AND 24 THEN
    RAISE EXCEPTION 'Choose a valid option';
  END IF;

  SELECT s.* INTO v_session
  FROM public.asikon_course_quiz_sessions s
  WHERE s.id = p_session AND s.user_id = v_user
  FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'Quiz session unavailable'; END IF;

  SELECT a.* INTO v_answer
  FROM public.asikon_course_quiz_answers a
  WHERE a.session_id = p_session AND a.question_id_snapshot = p_question;

  IF FOUND THEN
    IF v_answer.selected_option <> p_answer THEN
      RAISE EXCEPTION 'Question already answered in another tab';
    END IF;
    RETURN v_answer;
  END IF;

  IF v_session.status <> 'in_progress' OR now() >= v_session.deadline_at THEN
    RAISE EXCEPTION 'Quiz deadline has passed';
  END IF;

  SELECT item INTO v_question
  FROM jsonb_array_elements(v_session.question_manifest) item
  WHERE item->>'id' = p_question::text;

  IF v_question IS NULL THEN RAISE EXCEPTION 'Question is not part of this quiz'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_question->'options') option
    WHERE option->>'id' = p_answer
  ) THEN RAISE EXCEPTION 'Choose one of the listed options'; END IF;

  SELECT k.correct_option,k.points INTO v_correct,v_points
  FROM asikon_private.asikon_course_quiz_session_keys k
  WHERE k.session_id = p_session AND k.question_id_snapshot = p_question;

  IF NOT FOUND THEN RAISE EXCEPTION 'Quiz answer key is unavailable'; END IF;
  v_is_correct := (p_answer = v_correct);

  INSERT INTO public.asikon_course_quiz_answers (
    session_id,user_id,course_id,topic_id,topic_title_snapshot,quiz_id_snapshot,
    question_id,question_id_snapshot,question_prompt_snapshot,options_snapshot,
    selected_option,is_correct,points_awarded,points_possible
  )
  VALUES (
    p_session,v_user,v_session.course_id,v_session.topic_id,v_session.topic_title_snapshot,
    v_session.quiz_id_snapshot,
    CASE WHEN EXISTS (SELECT 1 FROM public.asikon_course_quiz_questions q WHERE q.id=p_question)
      THEN p_question ELSE NULL END,
    p_question,v_question->>'prompt',v_question->'options',p_answer,v_is_correct,
    CASE WHEN v_is_correct THEN v_points ELSE 0 END,v_points
  )
  ON CONFLICT (session_id,question_id_snapshot) DO NOTHING
  RETURNING * INTO v_answer;

  IF v_answer.id IS NULL THEN
    SELECT a.* INTO v_answer FROM public.asikon_course_quiz_answers a
    WHERE a.session_id=p_session AND a.question_id_snapshot=p_question;
    IF v_answer.selected_option <> p_answer THEN
      RAISE EXCEPTION 'Question already answered in another tab';
    END IF;
  END IF;

  DELETE FROM public.asikon_course_quiz_drafts
  WHERE session_id=p_session AND question_id_snapshot=p_question;

  RETURN v_answer;
END;
$$;

CREATE OR REPLACE FUNCTION public.asikon_course_quiz_finalize(p_session uuid)
RETURNS public.asikon_course_quiz_sessions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_session public.asikon_course_quiz_sessions%ROWTYPE;
  v_answered integer;
  v_questions integer;
  v_score numeric(10,2);
  v_status text;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;

  SELECT s.* INTO v_session
  FROM public.asikon_course_quiz_sessions s
  WHERE s.id=p_session AND s.user_id=v_user
  FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'Quiz session unavailable'; END IF;
  IF v_session.status IN ('completed','expired') THEN RETURN v_session; END IF;

  SELECT count(*)::integer, COALESCE(sum(points_awarded),0)
  INTO v_answered,v_score
  FROM public.asikon_course_quiz_answers a
  WHERE a.session_id=p_session AND a.user_id=v_user;

  v_questions := jsonb_array_length(v_session.question_manifest);
  IF now() < v_session.deadline_at AND v_answered < v_questions THEN
    RAISE EXCEPTION 'Quiz is still in progress';
  END IF;

  v_status := CASE WHEN now() >= v_session.deadline_at THEN 'expired' ELSE 'completed' END;

  UPDATE public.asikon_course_quiz_sessions
  SET status=v_status,score=v_score,completed_at=now()
  WHERE id=p_session
  RETURNING * INTO v_session;

  RETURN v_session;
END;
$$;

CREATE OR REPLACE FUNCTION public.asikon_course_viva_submit(
  p_request uuid,
  p_course uuid,
  p_topic uuid,
  p_prompt uuid,
  p_transcript text,
  p_language text,
  p_transcript_source text,
  p_transcript_confirmed boolean,
  p_confidence smallint DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_prompt public.asikon_course_viva_prompts%ROWTYPE;
  v_rubric asikon_private.asikon_course_viva_rubrics%ROWTYPE;
  v_existing public.asikon_course_viva_attempts%ROWTYPE;
  v_attempt public.asikon_course_viva_attempts%ROWTYPE;
  v_homework public.asikon_course_homework%ROWTYPE;
  v_timezone text;
  v_due_date date;
  v_text text;
  v_required_hits text[];
  v_partial_hits text[];
  v_missing text[];
  v_score numeric(5,2);
  v_outcome text;
  v_feedback text;
  v_prompt_text text;
  v_source_key text;
  v_title text;
  v_reason text;
  v_expected text;
  v_minutes integer;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF p_request IS NULL OR p_course IS NULL OR p_topic IS NULL OR p_prompt IS NULL THEN
    RAISE EXCEPTION 'Oral assessment request is incomplete';
  END IF;
  IF p_transcript IS NULL OR char_length(btrim(p_transcript)) NOT BETWEEN 1 AND 3000 THEN
    RAISE EXCEPTION 'A transcript is required';
  END IF;
  IF p_transcript_confirmed IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Confirm the recognized transcript before evaluation';
  END IF;
  IF p_language NOT IN ('en','bn') THEN RAISE EXCEPTION 'Unsupported viva language'; END IF;
  IF p_transcript_source NOT IN ('web_speech_api','android_speech_recognizer','manual') THEN
    RAISE EXCEPTION 'Unsupported transcript source';
  END IF;
  IF p_confidence IS NOT NULL AND p_confidence NOT BETWEEN 1 AND 5 THEN
    RAISE EXCEPTION 'Confidence must be between 1 and 5';
  END IF;

  SELECT * INTO v_existing
  FROM public.asikon_course_viva_attempts
  WHERE user_id=v_user AND request_id=p_request;

  IF FOUND THEN
    IF v_existing.course_id <> p_course OR v_existing.topic_id IS DISTINCT FROM p_topic
       OR v_existing.prompt_id IS DISTINCT FROM p_prompt
       OR v_existing.transcript <> btrim(p_transcript)
       OR v_existing.language <> p_language
       OR v_existing.transcript_source <> p_transcript_source
       OR v_existing.confidence IS DISTINCT FROM p_confidence THEN
      RAISE EXCEPTION 'Oral assessment request conflict';
    END IF;
    SELECT * INTO v_homework
    FROM public.asikon_course_homework h
    WHERE h.source_viva_attempt_id=v_existing.id;
    RETURN jsonb_build_object('attempt',to_jsonb(v_existing),'homework',to_jsonb(v_homework));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.asikon_course_enrollments e
    JOIN public.asikon_platform_courses c ON c.id=e.course_id
    WHERE e.user_id=v_user AND e.course_id=p_course AND e.status='active'
      AND c.status='published' AND c.visibility='public'
  ) AND NOT public.asikon_has_platform_role('admin') THEN
    RAISE EXCEPTION 'Active course enrollment required';
  END IF;

  SELECT * INTO v_prompt
  FROM public.asikon_course_viva_prompts v
  WHERE v.id=p_prompt AND v.course_id=p_course
    AND v.topic_id=p_topic AND v.status='published';

  IF NOT FOUND THEN RAISE EXCEPTION 'Voice viva prompt unavailable'; END IF;

  SELECT * INTO v_rubric
  FROM asikon_private.asikon_course_viva_rubrics r
  WHERE r.prompt_id=p_prompt;

  IF NOT FOUND THEN RAISE EXCEPTION 'Voice viva rubric unavailable'; END IF;

  v_text := lower(regexp_replace(btrim(p_transcript), '\\s+', ' ', 'g'));
  SELECT COALESCE(array_agg(term),ARRAY[]::text[])
  INTO v_required_hits
  FROM unnest(v_rubric.required_terms) term
  WHERE strpos(v_text,lower(term)) > 0;

  SELECT COALESCE(array_agg(term),ARRAY[]::text[])
  INTO v_partial_hits
  FROM unnest(v_rubric.partial_terms) term
  WHERE strpos(v_text,lower(term)) > 0;

  SELECT COALESCE(array_agg(term),ARRAY[]::text[])
  INTO v_missing
  FROM unnest(v_rubric.required_terms) term
  WHERE strpos(v_text,lower(term)) = 0;

  IF char_length(btrim(p_transcript)) < v_rubric.min_transcript_chars THEN
    v_outcome := 'uncertain';
    v_score := NULL;
  ELSE
    v_score := round(
      100.0 * (
        cardinality(v_required_hits) + (0.5 * cardinality(v_partial_hits))
      ) / greatest(
        1,
        cardinality(v_rubric.required_terms) + (0.5 * cardinality(v_rubric.partial_terms))
      ),
      2
    );
    v_score := least(100,greatest(0,v_score));
    v_outcome := CASE
      WHEN v_score >= 75 THEN 'correct'
      WHEN v_score >= 40 THEN 'partial'
      ELSE 'incorrect'
    END;
  END IF;

  v_prompt_text := CASE WHEN p_language='bn' AND v_prompt.prompt_bn <> ''
    THEN v_prompt.prompt_bn ELSE v_prompt.prompt_en END;

  v_feedback := CASE
    WHEN v_outcome='correct' AND p_language='bn' THEN v_rubric.feedback_correct_bn
    WHEN v_outcome='correct' THEN v_rubric.feedback_correct_en
    WHEN v_outcome='partial' AND p_language='bn' THEN v_rubric.feedback_partial_bn
    WHEN v_outcome='partial' THEN v_rubric.feedback_partial_en
    WHEN v_outcome='incorrect' AND p_language='bn' THEN v_rubric.feedback_incorrect_bn
    WHEN v_outcome='incorrect' THEN v_rubric.feedback_incorrect_en
    WHEN p_language='bn' THEN v_rubric.feedback_uncertain_bn
    ELSE v_rubric.feedback_uncertain_en
  END;

  IF cardinality(v_required_hits) > 0 THEN
    v_feedback := v_feedback || ' ' || CASE WHEN p_language='bn'
      THEN 'যে ধারণাগুলো সঠিকভাবে এসেছে: '
      ELSE 'Concepts identified: ' END || array_to_string(v_required_hits,', ') || '.';
  END IF;
  IF cardinality(v_missing) > 0 THEN
    v_feedback := v_feedback || ' ' || CASE WHEN p_language='bn'
      THEN 'আরও অনুশীলন করুন: '
      ELSE 'Review these concepts: ' END || array_to_string(v_missing,', ') || '.';
  END IF;

  v_source_key := 'viva:' || p_request::text;
  v_timezone := 'UTC';
  SELECT COALESCE(NULLIF(p.timezone,''),'UTC') INTO v_timezone
  FROM public.asikon_profiles p WHERE p.id=v_user;
  v_due_date := (now() AT TIME ZONE v_timezone)::date + 1;

  INSERT INTO public.asikon_course_viva_attempts (
    request_id,user_id,course_id,topic_id,topic_title_snapshot,prompt_id,
    prompt_snapshot,learning_objective_snapshot,transcript,language,
    transcript_source,transcript_confirmed,confidence,outcome,score,
    matched_terms,missed_terms,feedback,evaluation_mode
  )
  VALUES (
    p_request,v_user,p_course,p_topic,v_prompt.topic_title_snapshot,p_prompt,
    v_prompt_text,v_prompt.learning_objective,btrim(p_transcript),p_language,
    p_transcript_source,true,p_confidence,v_outcome,v_score,
    to_jsonb(v_required_hits),to_jsonb(v_missing),v_feedback,'assisted_demo_rubric'
  )
  ON CONFLICT (user_id,request_id) DO NOTHING
  RETURNING * INTO v_attempt;

  IF v_attempt.id IS NULL THEN
    SELECT * INTO v_existing FROM public.asikon_course_viva_attempts
    WHERE user_id=v_user AND request_id=p_request;
    IF v_existing.transcript <> btrim(p_transcript)
       OR v_existing.prompt_id IS DISTINCT FROM p_prompt THEN
      RAISE EXCEPTION 'Oral assessment request conflict';
    END IF;
    SELECT * INTO v_homework FROM public.asikon_course_homework
    WHERE source_viva_attempt_id=v_existing.id;
    RETURN jsonb_build_object('attempt',to_jsonb(v_existing),'homework',to_jsonb(v_homework));
  END IF;

  IF v_outcome='correct' THEN
    v_title := 'Apply the learning objective in two examples';
    v_reason := 'Your oral explanation met the key learning objective. Extend it without prompts.';
    v_expected := 'Explain the concept independently and solve two new examples.';
    v_minutes := 15;
  ELSIF v_outcome='partial' THEN
    v_title := 'Review the missing concept and practise three examples';
    v_reason := 'Your oral answer showed partial understanding; some required concepts need revision.';
    v_expected := 'Explain the missing concepts and complete three related examples.';
    v_minutes := 20;
  ELSIF v_outcome='incorrect' THEN
    v_title := 'Rebuild the topic from the lesson';
    v_reason := 'Your oral answer did not yet demonstrate the required learning objective.';
    v_expected := 'Review the lesson, then explain the concept with one worked example.';
    v_minutes := 25;
  ELSE
    v_title := 'Repeat the oral explanation with more detail';
    v_reason := 'The transcript was too short to assess reliably; clarify the answer and try again.';
    v_expected := 'Give a complete explanation and confirm the recognized transcript.';
    v_minutes := 10;
  END IF;

  -- A newer oral result supersedes, but never deletes, the previous next-day task.
  UPDATE public.asikon_course_homework
  SET status='superseded'
  WHERE user_id=v_user AND course_id=p_course
    AND topic_id=p_topic AND due_date=v_due_date AND status='planned';

  INSERT INTO public.asikon_course_homework (
    user_id,course_id,topic_id,topic_title_snapshot,source_viva_attempt_id,
    source_key,title,reason,expected_outcome,minutes,due_date,status
  )
  VALUES (
    v_user,p_course,p_topic,v_prompt.topic_title_snapshot,v_attempt.id,
    v_source_key,v_title,v_reason,v_expected,v_minutes,v_due_date,'planned'
  )
  RETURNING * INTO v_homework;

  RETURN jsonb_build_object('attempt',to_jsonb(v_attempt),'homework',to_jsonb(v_homework));
END;
$$;

CREATE OR REPLACE FUNCTION public.asikon_course_topic_mastery(p_course uuid)
RETURNS TABLE (
  topic_id uuid,
  topic_title text,
  mcq_attempts integer,
  mcq_accuracy numeric,
  viva_attempts integer,
  viva_accuracy numeric,
  uncertain_viva integer,
  repeated_mistakes integer,
  average_confidence numeric,
  mastery_score numeric,
  mastery_status text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user uuid := auth.uid();
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.asikon_course_enrollments e
    WHERE e.user_id=v_user AND e.course_id=p_course AND e.status='active'
  ) AND NOT public.asikon_has_platform_role('admin') THEN
    RAISE EXCEPTION 'Active course enrollment required';
  END IF;

  RETURN QUERY
  WITH evidence AS (
    SELECT e.* FROM public.asikon_course_topic_evidence e
    WHERE e.user_id=v_user AND e.course_id=p_course
  ),
  stats AS (
    SELECT
      e.topic_id,
      e.topic_title_snapshot,
      count(*) FILTER (WHERE e.source_type='mcq')::integer AS mcq_count,
      COALESCE(avg(e.score) FILTER (WHERE e.source_type='mcq'),0)::numeric(5,2) AS mcq_rate,
      count(*) FILTER (WHERE e.source_type='viva' AND e.outcome <> 'uncertain')::integer AS viva_count,
      COALESCE(avg(e.score) FILTER (WHERE e.source_type='viva' AND e.outcome <> 'uncertain'),0)::numeric(5,2) AS viva_rate,
      count(*) FILTER (WHERE e.source_type='viva' AND e.outcome='uncertain')::integer AS uncertain_count,
      count(*) FILTER (WHERE e.outcome='incorrect')::integer AS mistakes,
      avg(e.confidence) FILTER (WHERE e.source_type='viva')::numeric(5,2) AS confidence_rate
    FROM evidence e
    GROUP BY e.topic_id,e.topic_title_snapshot
  )
  SELECT
    s.topic_id,
    s.topic_title_snapshot,
    s.mcq_count,
    s.mcq_rate,
    s.viva_count,
    s.viva_rate,
    s.uncertain_count,
    s.mistakes,
    s.confidence_rate,
    CASE WHEN s.mcq_count >= 2 AND s.viva_count >= 1
      THEN round((s.mcq_rate * 0.60) + (s.viva_rate * 0.40),0)
      ELSE NULL END,
    CASE
      WHEN s.mcq_count < 2 OR s.viva_count < 1 THEN 'insufficient_evidence'
      WHEN round((s.mcq_rate * 0.60) + (s.viva_rate * 0.40),0) >= 80 THEN 'mastered'
      WHEN round((s.mcq_rate * 0.60) + (s.viva_rate * 0.40),0) >= 50 THEN 'developing'
      ELSE 'needs_review'
    END
  FROM stats s
  ORDER BY s.topic_title_snapshot;
END;
$$;

CREATE OR REPLACE FUNCTION public.asikon_course_complete_homework(p_id uuid)
RETURNS public.asikon_course_homework
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_homework public.asikon_course_homework%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;

  UPDATE public.asikon_course_homework
  SET status='completed',completed_at=COALESCE(completed_at,now())
  WHERE id=p_id AND user_id=auth.uid() AND status='planned'
  RETURNING * INTO v_homework;

  IF v_homework.id IS NULL THEN
    SELECT * INTO v_homework FROM public.asikon_course_homework
    WHERE id=p_id AND user_id=auth.uid() AND status='completed';
  END IF;

  IF v_homework.id IS NULL THEN RAISE EXCEPTION 'Homework unavailable'; END IF;
  RETURN v_homework;
END;
$$;

CREATE OR REPLACE VIEW public.asikon_course_topic_evidence
WITH (security_invoker = true)
AS
  SELECT
    a.user_id,a.course_id,a.topic_id,a.topic_title_snapshot,
    'mcq'::text AS source_type,a.id AS source_id,
    CASE WHEN a.is_correct THEN 'correct' ELSE 'incorrect' END::text AS outcome,
    CASE WHEN a.points_possible > 0
      THEN round(100.0 * a.points_awarded / a.points_possible,2)
      ELSE 0::numeric END AS score,
    NULL::smallint AS confidence,
    a.question_id_snapshot::text AS evidence_key,
    a.submitted_at AS created_at
  FROM public.asikon_course_quiz_answers a
  UNION ALL
  SELECT
    v.user_id,v.course_id,v.topic_id,v.topic_title_snapshot,
    'viva'::text AS source_type,v.id AS source_id,v.outcome,v.score,
    v.confidence,v.prompt_id::text AS evidence_key,v.created_at
  FROM public.asikon_course_viva_attempts v;

GRANT SELECT ON public.asikon_course_topic_evidence TO authenticated;

REVOKE ALL ON FUNCTION public.asikon_course_quiz_start(uuid,uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.asikon_course_quiz_save_draft(uuid,uuid,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.asikon_course_quiz_submit_answer(uuid,uuid,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.asikon_course_quiz_finalize(uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.asikon_course_viva_submit(uuid,uuid,uuid,uuid,text,text,text,boolean,smallint) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.asikon_course_topic_mastery(uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.asikon_course_complete_homework(uuid) FROM PUBLIC,anon;

GRANT EXECUTE ON FUNCTION public.asikon_course_quiz_start(uuid,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.asikon_course_quiz_save_draft(uuid,uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.asikon_course_quiz_submit_answer(uuid,uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.asikon_course_quiz_finalize(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.asikon_course_viva_submit(uuid,uuid,uuid,uuid,text,text,text,boolean,smallint) TO authenticated;
GRANT EXECUTE ON FUNCTION public.asikon_course_topic_mastery(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.asikon_course_complete_homework(uuid) TO authenticated;
