-- Hardening follow-up for the new course assessment engine.
-- This is a new migration; previously applied migrations are never edited.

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

  IF NEW.topic_id IS NULL THEN
    IF TG_OP = 'INSERT' OR EXISTS (
      SELECT 1 FROM public.asikon_course_topics t WHERE t.id = OLD.topic_id
    ) THEN
      RAISE EXCEPTION 'Every active MCQ must belong to a course topic';
    END IF;
  ELSIF NOT EXISTS (
    SELECT 1 FROM public.asikon_course_topics t
    WHERE t.id = NEW.topic_id AND t.course_id = NEW.course_id
  ) THEN
    RAISE EXCEPTION 'Every active MCQ must belong to a course topic';
  END IF;

  IF NEW.lesson_id IS NOT NULL AND NEW.topic_id IS NOT NULL AND NOT EXISTS (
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
  IF NEW.topic_id IS NULL THEN
    IF TG_OP = 'INSERT' OR EXISTS (
      SELECT 1 FROM public.asikon_course_topics t WHERE t.id = OLD.topic_id
    ) THEN
      RAISE EXCEPTION 'Quiz must belong to a topic in its course';
    END IF;
  ELSIF NOT EXISTS (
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
  IF NEW.topic_id IS NULL THEN
    IF TG_OP = 'INSERT' OR EXISTS (
      SELECT 1 FROM public.asikon_course_topics t WHERE t.id = OLD.topic_id
    ) THEN
      RAISE EXCEPTION 'Voice viva must evaluate a topic in its course';
    END IF;
  ELSIF NOT EXISTS (
    SELECT 1 FROM public.asikon_course_topics t
    WHERE t.id = NEW.topic_id AND t.course_id = NEW.course_id
  ) THEN
    RAISE EXCEPTION 'Voice viva must evaluate a topic in its course';
  END IF;
  RETURN NEW;
END;
$$;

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

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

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
    AND EXISTS (SELECT 1 FROM public.asikon_course_localizations c WHERE c.course_id = p_course AND c.locale = 'en')
    AND (
      (SELECT c.language_mode FROM public.asikon_platform_courses c WHERE c.id = p_course) <> 'both'
      OR EXISTS (SELECT 1 FROM public.asikon_course_localizations c WHERE c.course_id = p_course AND c.locale = 'bn')
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.asikon_course_topics t
      WHERE t.course_id = p_course
        AND (
          NOT EXISTS (
            SELECT 1 FROM public.asikon_course_topic_localizations tl
            WHERE tl.topic_id=t.id AND tl.locale='en'
          )
          OR (
            (SELECT c.language_mode FROM public.asikon_platform_courses c WHERE c.id=p_course) = 'both'
            AND NOT EXISTS (
              SELECT 1 FROM public.asikon_course_topic_localizations tl
              WHERE tl.topic_id=t.id AND tl.locale='bn'
            )
          )
          OR NOT EXISTS (
            SELECT 1 FROM public.asikon_course_lessons l
            WHERE l.course_id=p_course AND l.topic_id=t.id
          )
          OR NOT EXISTS (
            SELECT 1
            FROM public.asikon_course_quizzes q
            JOIN public.asikon_course_quiz_questions qq ON qq.quiz_id=q.id
            LEFT JOIN asikon_private.asikon_course_quiz_answer_keys k ON k.question_id=qq.id
            WHERE q.course_id=p_course AND q.topic_id=t.id AND q.status='published'
            GROUP BY q.id
            HAVING count(qq.id)>=2 AND count(k.question_id)=count(qq.id)
          )
          OR NOT EXISTS (
            SELECT 1
            FROM public.asikon_course_viva_prompts v
            JOIN asikon_private.asikon_course_viva_rubrics r ON r.prompt_id=v.id
            WHERE v.course_id=p_course AND v.topic_id=t.id AND v.status='published'
          )
        )
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.asikon_course_lessons l
      WHERE l.course_id = p_course
        AND (
          NOT EXISTS (
            SELECT 1 FROM public.asikon_course_lesson_localizations ll
            WHERE ll.lesson_id=l.id AND ll.locale='en'
              AND (char_length(btrim(ll.content))>=20 OR char_length(btrim(ll.instructions))>=20)
          )
          OR (
            (SELECT c.language_mode FROM public.asikon_platform_courses c WHERE c.id=p_course)='both'
            AND NOT EXISTS (
              SELECT 1 FROM public.asikon_course_lesson_localizations ll
              WHERE ll.lesson_id=l.id AND ll.locale='bn'
                AND (char_length(btrim(ll.content))>=20 OR char_length(btrim(ll.instructions))>=20)
            )
          )
        )
    );
$$;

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
  JOIN public.asikon_platform_courses c ON c.id=q.course_id
  WHERE q.id=p_quiz AND q.status='published' AND q.topic_id IS NOT NULL
    AND c.status='published' AND c.visibility='public'
    AND CASE WHEN c.offer_active AND c.offer_price_paisa IS NOT NULL
      THEN c.offer_price_paisa ELSE c.regular_price_paisa END=0;

  IF NOT FOUND THEN RAISE EXCEPTION 'Quiz unavailable'; END IF;

  IF NOT public.asikon_has_platform_role('admin') AND NOT EXISTS (
    SELECT 1 FROM public.asikon_course_enrollments e
    WHERE e.user_id=v_user AND e.course_id=v_quiz.course_id AND e.status='active'
  ) THEN RAISE EXCEPTION 'Active course enrollment required'; END IF;

  SELECT s.* INTO v_session FROM public.asikon_course_quiz_sessions s WHERE s.id=p_request;
  IF FOUND THEN
    IF v_session.user_id<>v_user OR v_session.quiz_id_snapshot<>p_quiz THEN
      RAISE EXCEPTION 'Quiz request conflict';
    END IF;
    RETURN v_session;
  END IF;

  UPDATE public.asikon_course_quiz_sessions
  SET status='expired',completed_at=COALESCE(completed_at,now())
  WHERE user_id=v_user AND quiz_id_snapshot=p_quiz
    AND status='in_progress' AND deadline_at<=now();

  SELECT s.* INTO v_session
  FROM public.asikon_course_quiz_sessions s
  WHERE s.user_id=v_user AND s.quiz_id_snapshot=p_quiz
    AND s.status='in_progress' AND s.deadline_at>now()
  ORDER BY s.started_at DESC
  LIMIT 1
  FOR UPDATE;
  IF FOUND THEN RETURN v_session; END IF;

  SELECT count(*)::integer,count(k.question_id)::integer,COALESCE(sum(q.points),0)
  INTO v_count,v_key_count,v_total
  FROM public.asikon_course_quiz_questions q
  LEFT JOIN asikon_private.asikon_course_quiz_answer_keys k ON k.question_id=q.id
  WHERE q.quiz_id=p_quiz;

  IF v_count<2 OR v_key_count<>v_count OR v_total<=0 THEN
    RAISE EXCEPTION 'Quiz requires at least two complete MCQs with answer keys';
  END IF;

  SELECT jsonb_agg(jsonb_build_object(
    'id',q.id::text,'prompt',q.prompt,'options',q.options,
    'explanation',q.explanation,'points',q.points,'sort_order',q.sort_order
  ) ORDER BY q.sort_order,q.id)
  INTO v_manifest
  FROM public.asikon_course_quiz_questions q
  WHERE q.quiz_id=p_quiz;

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
  JOIN asikon_private.asikon_course_quiz_answer_keys k ON k.question_id=q.id
  WHERE q.quiz_id=p_quiz;

  RETURN v_session;
END;
$$;

CREATE OR REPLACE FUNCTION public.asikon_course_quiz_save_draft(
  p_session uuid,p_question uuid,p_answer text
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

  SELECT s.* INTO v_session FROM public.asikon_course_quiz_sessions s
  WHERE s.id=p_session AND s.user_id=v_user FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Quiz session unavailable'; END IF;
  IF v_session.status<>'in_progress' OR now()>=v_session.deadline_at THEN
    RAISE EXCEPTION 'Quiz deadline has passed';
  END IF;

  SELECT item INTO v_question
  FROM jsonb_array_elements(v_session.question_manifest) item
  WHERE item->>'id'=p_question::text;
  IF v_question IS NULL THEN RAISE EXCEPTION 'Question is not part of this quiz'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_question->'options') option WHERE option->>'id'=p_answer
  ) THEN RAISE EXCEPTION 'Choose one of the listed options'; END IF;
  IF EXISTS (
    SELECT 1 FROM public.asikon_course_quiz_answers a
    WHERE a.session_id=p_session AND a.question_id_snapshot=p_question
  ) THEN RAISE EXCEPTION 'Question has already been submitted'; END IF;

  INSERT INTO public.asikon_course_quiz_drafts(session_id,user_id,question_id_snapshot,selected_option)
  VALUES(p_session,v_user,p_question,p_answer)
  ON CONFLICT(session_id,question_id_snapshot)
  DO UPDATE SET selected_option=EXCLUDED.selected_option,updated_at=now()
  RETURNING * INTO v_draft;
  RETURN v_draft;
END;
$$;

CREATE OR REPLACE FUNCTION public.asikon_course_viva_submit(
  p_request uuid,p_course uuid,p_topic uuid,p_prompt uuid,p_transcript text,
  p_language text,p_transcript_source text,p_transcript_confirmed boolean,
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
  v_timezone text := 'UTC';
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
  IF p_language IS NULL OR p_language NOT IN ('en','bn') THEN
    RAISE EXCEPTION 'Unsupported viva language';
  END IF;
  IF p_transcript_source IS NULL OR p_transcript_source NOT IN ('web_speech_api','android_speech_recognizer','manual') THEN
    RAISE EXCEPTION 'Unsupported transcript source';
  END IF;
  IF p_confidence IS NOT NULL AND p_confidence NOT BETWEEN 1 AND 5 THEN
    RAISE EXCEPTION 'Confidence must be between 1 and 5';
  END IF;

  SELECT * INTO v_existing FROM public.asikon_course_viva_attempts
  WHERE user_id=v_user AND request_id=p_request;
  IF FOUND THEN
    IF v_existing.course_id<>p_course
       OR (v_existing.topic_id IS NOT NULL AND v_existing.topic_id<>p_topic)
       OR (v_existing.prompt_id IS NOT NULL AND v_existing.prompt_id<>p_prompt)
       OR v_existing.transcript<>btrim(p_transcript)
       OR v_existing.language<>p_language
       OR v_existing.transcript_source<>p_transcript_source
       OR v_existing.confidence IS DISTINCT FROM p_confidence THEN
      RAISE EXCEPTION 'Oral assessment request conflict';
    END IF;
    SELECT * INTO v_homework FROM public.asikon_course_homework h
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

  SELECT * INTO v_prompt FROM public.asikon_course_viva_prompts v
  WHERE v.id=p_prompt AND v.course_id=p_course AND v.topic_id=p_topic AND v.status='published';
  IF NOT FOUND THEN RAISE EXCEPTION 'Voice viva prompt unavailable'; END IF;

  SELECT * INTO v_rubric FROM asikon_private.asikon_course_viva_rubrics r
  WHERE r.prompt_id=p_prompt;
  IF NOT FOUND THEN RAISE EXCEPTION 'Voice viva rubric unavailable'; END IF;

  v_text := lower(regexp_replace(btrim(p_transcript), E'\\s+', ' ', 'g'));
  SELECT COALESCE(array_agg(term),ARRAY[]::text[]) INTO v_required_hits
  FROM unnest(v_rubric.required_terms) term WHERE strpos(v_text,lower(term))>0;
  SELECT COALESCE(array_agg(term),ARRAY[]::text[]) INTO v_partial_hits
  FROM unnest(v_rubric.partial_terms) term WHERE strpos(v_text,lower(term))>0;
  SELECT COALESCE(array_agg(term),ARRAY[]::text[]) INTO v_missing
  FROM unnest(v_rubric.required_terms) term WHERE strpos(v_text,lower(term))=0;

  IF char_length(btrim(p_transcript)) < v_rubric.min_transcript_chars THEN
    v_outcome:='uncertain'; v_score:=NULL;
  ELSE
    -- Required concepts determine the base score; partial concepts add a small bonus.
    -- A complete answer can still earn 100 even when no optional term is used.
    v_score:=round(100.0*(cardinality(v_required_hits)+(0.5*cardinality(v_partial_hits)))
      / greatest(1,cardinality(v_rubric.required_terms)),2);
    v_score:=least(100,greatest(0,v_score));
    v_outcome:=CASE WHEN v_score>=75 THEN 'correct' WHEN v_score>=40 THEN 'partial' ELSE 'incorrect' END;
  END IF;

  v_prompt_text:=CASE WHEN p_language='bn' AND v_prompt.prompt_bn<>'' THEN v_prompt.prompt_bn ELSE v_prompt.prompt_en END;
  v_feedback:=CASE
    WHEN v_outcome='correct' AND p_language='bn' THEN v_rubric.feedback_correct_bn
    WHEN v_outcome='correct' THEN v_rubric.feedback_correct_en
    WHEN v_outcome='partial' AND p_language='bn' THEN v_rubric.feedback_partial_bn
    WHEN v_outcome='partial' THEN v_rubric.feedback_partial_en
    WHEN v_outcome='incorrect' AND p_language='bn' THEN v_rubric.feedback_incorrect_bn
    WHEN v_outcome='incorrect' THEN v_rubric.feedback_incorrect_en
    WHEN p_language='bn' THEN v_rubric.feedback_uncertain_bn
    ELSE v_rubric.feedback_uncertain_en
  END;
  IF cardinality(v_required_hits)>0 THEN
    v_feedback:=v_feedback||' '||CASE WHEN p_language='bn' THEN 'যে ধারণাগুলো সঠিকভাবে এসেছে: ' ELSE 'Concepts identified: ' END||array_to_string(v_required_hits,', ')||'.';
  END IF;
  IF cardinality(v_missing)>0 THEN
    v_feedback:=v_feedback||' '||CASE WHEN p_language='bn' THEN 'আরও অনুশীলন করুন: ' ELSE 'Review these concepts: ' END||array_to_string(v_missing,', ')||'.';
  END IF;

  SELECT COALESCE(NULLIF(p.timezone,''),'UTC') INTO v_timezone
  FROM public.asikon_profiles p WHERE p.id=v_user;
  v_due_date:=(now() AT TIME ZONE v_timezone)::date+1;
  v_source_key:='viva:'||p_request::text;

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
  ON CONFLICT(user_id,request_id) DO NOTHING
  RETURNING * INTO v_attempt;

  IF v_attempt.id IS NULL THEN
    SELECT * INTO v_existing FROM public.asikon_course_viva_attempts
    WHERE user_id=v_user AND request_id=p_request;
    IF v_existing.transcript<>btrim(p_transcript)
       OR v_existing.prompt_id IS NOT NULL AND v_existing.prompt_id<>p_prompt THEN
      RAISE EXCEPTION 'Oral assessment request conflict';
    END IF;
    SELECT * INTO v_homework FROM public.asikon_course_homework
    WHERE source_viva_attempt_id=v_existing.id;
    RETURN jsonb_build_object('attempt',to_jsonb(v_existing),'homework',to_jsonb(v_homework));
  END IF;

  IF v_outcome='correct' THEN
    v_title:='Apply the learning objective in two examples';
    v_reason:='Your oral explanation met the key learning objective. Extend it without prompts.';
    v_expected:='Explain the concept independently and solve two new examples.';
    v_minutes:=15;
  ELSIF v_outcome='partial' THEN
    v_title:='Review the missing concept and practise three examples';
    v_reason:='Your oral answer showed partial understanding; some required concepts need revision.';
    v_expected:='Explain the missing concepts and complete three related examples.';
    v_minutes:=20;
  ELSIF v_outcome='incorrect' THEN
    v_title:='Rebuild the topic from the lesson';
    v_reason:='Your oral answer did not yet demonstrate the required learning objective.';
    v_expected:='Review the lesson, then explain the concept with one worked example.';
    v_minutes:=25;
  ELSE
    v_title:='Repeat the oral explanation with more detail';
    v_reason:='The transcript was too short to assess reliably; clarify the answer and try again.';
    v_expected:='Give a complete explanation and confirm the recognized transcript.';
    v_minutes:=10;
  END IF;

  UPDATE public.asikon_course_homework
  SET status='superseded'
  WHERE user_id=v_user AND course_id=p_course AND topic_id=p_topic
    AND due_date=v_due_date AND status='planned';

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

-- Keep DML restricted to course editors/admins via the existing RLS policies.
GRANT INSERT, UPDATE, DELETE ON
  public.asikon_course_quizzes,
  public.asikon_course_quiz_questions,
  public.asikon_course_viva_prompts
TO authenticated;
