-- Use the student's configured timezone for the daily guided-call limit.
-- Preserve all historical call rows; duplicate legacy local-day rows remain in history
-- with local_date NULL, while the earliest row claims the local day.

ALTER TABLE asikon_private.guided_calls
  ADD COLUMN IF NOT EXISTS id uuid;

ALTER TABLE asikon_private.guided_calls
  ADD COLUMN IF NOT EXISTS local_date date;

UPDATE asikon_private.guided_calls
SET id = gen_random_uuid()
WHERE id IS NULL;

ALTER TABLE asikon_private.guided_calls
  ALTER COLUMN id SET DEFAULT gen_random_uuid(),
  ALTER COLUMN id SET NOT NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'asikon_private.guided_calls'::regclass
      AND conname = 'guided_calls_pkey'
      AND contype = 'p'
  ) THEN
    ALTER TABLE asikon_private.guided_calls DROP CONSTRAINT guided_calls_pkey;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'asikon_private.guided_calls'::regclass
      AND contype = 'p'
  ) THEN
    ALTER TABLE asikon_private.guided_calls
      ADD CONSTRAINT guided_calls_pkey PRIMARY KEY (id);
  END IF;
END
$$;

WITH ranked AS (
  SELECT
    g.id,
    (g.started_at AT TIME ZONE COALESCE(NULLIF(p.timezone, ''), 'UTC'))::date AS local_day,
    row_number() OVER (
      PARTITION BY g.user_id,
        (g.started_at AT TIME ZONE COALESCE(NULLIF(p.timezone, ''), 'UTC'))::date
      ORDER BY g.started_at, g.request_id
    ) AS day_rank
  FROM asikon_private.guided_calls g
  LEFT JOIN public.asikon_profiles p ON p.id = g.user_id
)
UPDATE asikon_private.guided_calls g
SET local_date = CASE WHEN ranked.day_rank = 1 THEN ranked.local_day ELSE NULL END
FROM ranked
WHERE ranked.id = g.id;

-- Make both SECURITY DEFINER RPCs execute as the actual owner of their
-- private reservation table. This is robust across Supabase migration roles
-- and keeps direct authenticated table privileges revoked.
DO $$
DECLARE
  v_table_owner name;
BEGIN
  SELECT r.rolname INTO v_table_owner
  FROM pg_class c
  JOIN pg_roles r ON r.oid = c.relowner
  WHERE c.oid = 'asikon_private.guided_calls'::regclass;

  EXECUTE format('ALTER FUNCTION public.asikon_start_guided_call(uuid) SECURITY DEFINER');
  EXECUTE format('ALTER FUNCTION public.asikon_start_guided_call(uuid) OWNER TO %I', v_table_owner);
  EXECUTE format('ALTER FUNCTION public.asikon_reserve_call_turn(uuid,uuid) SECURITY INVOKER');
END
$$;

-- Schema name resolution only; authenticated users still have no direct table grants.
GRANT USAGE ON SCHEMA asikon_private TO authenticated;

-- The call-turn RPC is deliberately SECURITY INVOKER. Restrict direct table
-- access to a student's own call and only the fields needed to append turn IDs.
ALTER TABLE asikon_private.guided_calls ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS guided_calls_student_own_turns ON asikon_private.guided_calls;
CREATE POLICY guided_calls_student_own_turns
  ON asikon_private.guided_calls
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS guided_calls_student_own_read ON asikon_private.guided_calls;
CREATE POLICY guided_calls_student_own_read
  ON asikon_private.guided_calls
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));
GRANT SELECT (user_id, request_id, started_at, turns)
  ON asikon_private.guided_calls TO authenticated;
GRANT UPDATE (turns)
  ON asikon_private.guided_calls TO authenticated;

CREATE UNIQUE INDEX IF NOT EXISTS guided_calls_user_local_date_key
  ON asikon_private.guided_calls(user_id, local_date)
  WHERE local_date IS NOT NULL;

CREATE INDEX IF NOT EXISTS guided_calls_user_started_at
  ON asikon_private.guided_calls(user_id, started_at DESC);

CREATE OR REPLACE FUNCTION public.asikon_start_guided_call(p_request uuid)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_timezone text;
  v_local_date date;
  v_started timestamptz;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Sign in required';
  END IF;
  IF p_request IS NULL THEN
    RAISE EXCEPTION 'Call request is required';
  END IF;

  SELECT COALESCE(NULLIF(p.timezone, ''), 'UTC')
  INTO v_timezone
  FROM public.asikon_profiles p
  WHERE p.id = v_user;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Student profile not found';
  END IF;

  -- An identical retry must return the original reservation, even after the day ends.
  SELECT g.started_at
  INTO v_started
  FROM asikon_private.guided_calls g
  WHERE g.user_id = v_user AND g.request_id = p_request;

  IF FOUND THEN
    RETURN v_started;
  END IF;

  v_local_date := (now() AT TIME ZONE v_timezone)::date;

  INSERT INTO asikon_private.guided_calls (
    user_id, call_day, local_date, request_id
  )
  VALUES (
    v_user, (now() AT TIME ZONE 'UTC')::date, v_local_date, p_request
  )
  ON CONFLICT DO NOTHING
  RETURNING started_at INTO v_started;

  IF v_started IS NULL THEN
    -- A concurrent request for the same request ID is idempotent; a different
    -- request for this local date is the daily-call limit.
    SELECT g.started_at
    INTO v_started
    FROM asikon_private.guided_calls g
    WHERE g.user_id = v_user AND g.request_id = p_request;

    IF FOUND THEN
      RETURN v_started;
    END IF;

    RAISE EXCEPTION 'Daily call already used';
  END IF;

  RETURN v_started;
END;
$$;

REVOKE ALL ON FUNCTION public.asikon_start_guided_call(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.asikon_start_guided_call(uuid) TO authenticated;
-- Keep the reservation RPC's execution context explicit after replacing the
-- legacy function, without granting authenticated users direct table access.
ALTER FUNCTION public.asikon_start_guided_call(uuid) SECURITY DEFINER;
ALTER FUNCTION public.asikon_start_guided_call(uuid) OWNER TO postgres;
-- The existing turn-reservation RPC also updates this private table.
ALTER FUNCTION public.asikon_reserve_call_turn(uuid,uuid) SECURITY DEFINER;
ALTER FUNCTION public.asikon_reserve_call_turn(uuid,uuid) OWNER TO postgres;

COMMENT ON COLUMN asikon_private.guided_calls.call_day IS
  'Legacy UTC day retained for historical compatibility; daily limits use local_date.';
COMMENT ON COLUMN asikon_private.guided_calls.local_date IS
  'Student-local calendar day used for the one-guided-call-per-day limit.';
