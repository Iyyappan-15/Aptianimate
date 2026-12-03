-- ══════════════════════════════════════════════════════════════════════
-- Migration: 003 — Analytics, Atomic Progress RPCs & Locked Profile RLS
-- AptiAnimate
-- ══════════════════════════════════════════════════════════════════════

-- 1. Reconcile missing profile columns on fresh staging DBs
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS badges JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS streak_freeze_count INTEGER DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS current_streak INTEGER DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS longest_streak_ever INTEGER DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS daily_challenge_last_date DATE;

-- 2. Reconcile analytics tables (if not yet created from legacy scripts)
CREATE TABLE IF NOT EXISTS public.practice_sessions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  question_id TEXT NOT NULL,
  topic TEXT,
  solved BOOLEAN DEFAULT FALSE,
  time_seconds INTEGER DEFAULT 0,
  session_date DATE DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.practice_sessions ADD COLUMN IF NOT EXISTS attempt_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_practice_sessions_user_attempt_id
  ON public.practice_sessions(user_id, attempt_id)
  WHERE attempt_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_practice_sessions_user_date
  ON public.practice_sessions(user_id, session_date);

CREATE INDEX IF NOT EXISTS idx_practice_sessions_user_id
  ON public.practice_sessions(user_id);

CREATE TABLE IF NOT EXISTS public.daily_activity (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  activity_date DATE NOT NULL,
  problems_solved INTEGER DEFAULT 0,
  minutes_practiced INTEGER DEFAULT 0,
  topics_studied TEXT[] DEFAULT '{}',
  sessions_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(user_id, activity_date)
);

CREATE INDEX IF NOT EXISTS idx_daily_activity_user_date
  ON public.daily_activity(user_id, activity_date);

-- Idempotency table for bulk session submissions
CREATE TABLE IF NOT EXISTS public.practice_attempt_batches (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  attempt_id TEXT NOT NULL,
  activity_date DATE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(user_id, attempt_id)
);

ALTER TABLE public.practice_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_activity ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.practice_attempt_batches ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own sessions" ON public.practice_sessions;
CREATE POLICY "Users can view own sessions" ON public.practice_sessions
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own sessions" ON public.practice_sessions;
CREATE POLICY "Users can insert own sessions" ON public.practice_sessions
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own sessions" ON public.practice_sessions;
CREATE POLICY "Users can delete own sessions" ON public.practice_sessions
  FOR DELETE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can view own activity" ON public.daily_activity;
CREATE POLICY "Users can view own activity" ON public.daily_activity
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can upsert own activity" ON public.daily_activity;
CREATE POLICY "Users can upsert own activity" ON public.daily_activity
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own activity" ON public.daily_activity;
CREATE POLICY "Users can update own activity" ON public.daily_activity
  FOR UPDATE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own activity" ON public.daily_activity;
CREATE POLICY "Users can delete own activity" ON public.daily_activity
  FOR DELETE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can view own attempt batches" ON public.practice_attempt_batches;
CREATE POLICY "Users can view own attempt batches" ON public.practice_attempt_batches
  FOR SELECT USING (auth.uid() = user_id);

-- 3. Secure Helper & Locked Profile RLS Policies
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role IN ('admin', 'super_admin')
  );
$$;

DROP POLICY IF EXISTS "Users can create their own profile" ON public.profiles;
CREATE POLICY "Users can create their own profile" ON public.profiles
  FOR INSERT
  WITH CHECK (
    auth.uid() = id
    AND COALESCE(role, 'user') = 'user'
  );

DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
CREATE POLICY "Users can update their own profile" ON public.profiles
  FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND role IS NOT DISTINCT FROM (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
  );

DROP POLICY IF EXISTS "Admins can update any profile" ON public.profiles;
CREATE POLICY "Admins can update any profile" ON public.profiles
  FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can delete any profile" ON public.profiles;
CREATE POLICY "Admins can delete any profile" ON public.profiles
  FOR DELETE
  USING (public.is_admin());

-- 4. Atomic & Idempotent Single-Attempt Progress RPC
CREATE OR REPLACE FUNCTION public.record_practice_attempt(
  p_attempt_id TEXT,
  p_question_id TEXT,
  p_topic TEXT DEFAULT NULL,
  p_solved BOOLEAN DEFAULT FALSE,
  p_time_seconds INTEGER DEFAULT 0,
  p_activity_date DATE DEFAULT (timezone('Asia/Kolkata', now())::date)
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_inserted_id UUID;
  v_minutes INTEGER := GREATEST(0, ROUND(COALESCE(p_time_seconds, 0) / 60.0)::INTEGER);
  v_solved_inc INTEGER := CASE WHEN COALESCE(p_solved, FALSE) THEN 1 ELSE 0 END;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF p_attempt_id IS NULL OR length(trim(p_attempt_id)) = 0 THEN
    RAISE EXCEPTION 'p_attempt_id is required';
  END IF;

  INSERT INTO public.practice_sessions (
    user_id, question_id, topic, solved, time_seconds, session_date, attempt_id
  )
  VALUES (
    v_user_id, COALESCE(p_question_id, 'unknown'), p_topic, COALESCE(p_solved, FALSE),
    GREATEST(0, COALESCE(p_time_seconds, 0)), p_activity_date, p_attempt_id
  )
  ON CONFLICT (user_id, attempt_id) WHERE attempt_id IS NOT NULL DO NOTHING
  RETURNING id INTO v_inserted_id;

  IF v_inserted_id IS NULL THEN
    RETURN jsonb_build_object('recorded', false, 'duplicate', true);
  END IF;

  INSERT INTO public.daily_activity (
    user_id, activity_date, problems_solved, minutes_practiced, topics_studied, sessions_count, updated_at
  )
  VALUES (
    v_user_id,
    p_activity_date,
    v_solved_inc,
    v_minutes,
    CASE WHEN p_topic IS NOT NULL AND length(trim(p_topic)) > 0 THEN ARRAY[p_topic] ELSE '{}'::text[] END,
    1,
    now()
  )
  ON CONFLICT (user_id, activity_date) DO UPDATE SET
    problems_solved = public.daily_activity.problems_solved + EXCLUDED.problems_solved,
    minutes_practiced = public.daily_activity.minutes_practiced + EXCLUDED.minutes_practiced,
    topics_studied = CASE
      WHEN p_topic IS NOT NULL AND length(trim(p_topic)) > 0 AND NOT (p_topic = ANY(public.daily_activity.topics_studied))
        THEN array_append(public.daily_activity.topics_studied, p_topic)
      ELSE public.daily_activity.topics_studied
    END,
    sessions_count = public.daily_activity.sessions_count + 1,
    updated_at = now();

  RETURN jsonb_build_object('recorded', true, 'duplicate', false, 'session_id', v_inserted_id);
END;
$$;

-- 5. Atomic & Idempotent Bulk-Attempt Progress RPC
CREATE OR REPLACE FUNCTION public.record_bulk_practice_attempts(
  p_attempt_id TEXT,
  p_topic TEXT DEFAULT NULL,
  p_total_time_seconds INTEGER DEFAULT 0,
  p_results JSONB DEFAULT '[]'::jsonb,
  p_activity_date DATE DEFAULT (timezone('Asia/Kolkata', now())::date)
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_batch_id UUID;
  v_minutes INTEGER := GREATEST(1, ROUND(COALESCE(p_total_time_seconds, 0) / 60.0)::INTEGER);
  v_total_count INTEGER := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF p_attempt_id IS NULL OR length(trim(p_attempt_id)) = 0 THEN
    RAISE EXCEPTION 'p_attempt_id is required';
  END IF;

  IF jsonb_typeof(p_results) <> 'array' OR jsonb_array_length(p_results) = 0 THEN
    RETURN jsonb_build_object('recorded', false, 'duplicate', false, 'count', 0);
  END IF;

  INSERT INTO public.practice_attempt_batches (user_id, attempt_id, activity_date)
  VALUES (v_user_id, p_attempt_id, p_activity_date)
  ON CONFLICT (user_id, attempt_id) DO NOTHING
  RETURNING id INTO v_batch_id;

  IF v_batch_id IS NULL THEN
    RETURN jsonb_build_object('recorded', false, 'duplicate', true);
  END IF;

  INSERT INTO public.practice_sessions (user_id, question_id, topic, solved, time_seconds, session_date)
  SELECT
    v_user_id,
    COALESCE(NULLIF(r->>'questionId', ''), 'unknown'),
    p_topic,
    COALESCE((r->>'solved')::boolean, FALSE),
    0,
    p_activity_date
  FROM jsonb_array_elements(p_results) AS r;

  GET DIAGNOSTICS v_total_count = ROW_COUNT;

  INSERT INTO public.daily_activity (
    user_id, activity_date, problems_solved, minutes_practiced, topics_studied, sessions_count, updated_at
  )
  VALUES (
    v_user_id,
    p_activity_date,
    v_total_count,
    v_minutes,
    CASE WHEN p_topic IS NOT NULL AND length(trim(p_topic)) > 0 THEN ARRAY[p_topic] ELSE '{}'::text[] END,
    1,
    now()
  )
  ON CONFLICT (user_id, activity_date) DO UPDATE SET
    problems_solved = public.daily_activity.problems_solved + EXCLUDED.problems_solved,
    minutes_practiced = public.daily_activity.minutes_practiced + EXCLUDED.minutes_practiced,
    topics_studied = CASE
      WHEN p_topic IS NOT NULL AND length(trim(p_topic)) > 0 AND NOT (p_topic = ANY(public.daily_activity.topics_studied))
        THEN array_append(public.daily_activity.topics_studied, p_topic)
      ELSE public.daily_activity.topics_studied
    END,
    sessions_count = public.daily_activity.sessions_count + 1,
    updated_at = now();

  RETURN jsonb_build_object('recorded', true, 'duplicate', false, 'count', v_total_count);
END;
$$;

-- 6. Atomic Daily Challenge Completion RPC (no streak freeze race)
CREATE OR REPLACE FUNCTION public.complete_daily_challenge(
  p_activity_date DATE DEFAULT (timezone('Asia/Kolkata', now())::date)
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_new_freeze INTEGER;
  v_existing_freeze INTEGER;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  UPDATE public.profiles
  SET
    streak_freeze_count = LEAST(2, COALESCE(streak_freeze_count, 0) + 1),
    daily_challenge_last_date = p_activity_date
  WHERE id = v_user_id
    AND (daily_challenge_last_date IS NULL OR daily_challenge_last_date <> p_activity_date)
  RETURNING streak_freeze_count INTO v_new_freeze;

  IF v_new_freeze IS NULL THEN
    SELECT COALESCE(streak_freeze_count, 0) INTO v_existing_freeze
    FROM public.profiles WHERE id = v_user_id;
    RETURN jsonb_build_object('alreadyCompleted', true, 'streakFreezeCount', COALESCE(v_existing_freeze, 0));
  END IF;

  RETURN jsonb_build_object('alreadyCompleted', false, 'streakFreezeCount', v_new_freeze);
END;
$$;
