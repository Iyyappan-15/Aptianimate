-- ══════════════════════════════════════════════════════════════════════
-- Migration: 004 — Assessment Schema Reconciliation & Shared AI Quota
-- AptiAnimate
-- ══════════════════════════════════════════════════════════════════════

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

DO $$ BEGIN
  CREATE TYPE question_status AS ENUM ('draft', 'verified', 'published', 'archived');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS public.assessment_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category TEXT NOT NULL,
  topic TEXT NOT NULL,
  subtopic TEXT,
  difficulty TEXT NOT NULL,
  question TEXT NOT NULL,
  options JSONB NOT NULL,
  correct_answer TEXT NOT NULL,
  explanation TEXT,
  estimated_time INT,
  company_tags TEXT[],
  source TEXT,
  version INT DEFAULT 1,
  status question_status DEFAULT 'draft',
  created_by UUID REFERENCES auth.users(id),
  question_hash TEXT UNIQUE,
  random_seed FLOAT DEFAULT random(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_assessment_category ON public.assessment_questions(category, status);
CREATE INDEX IF NOT EXISTS idx_assessment_company ON public.assessment_questions USING GIN(company_tags);
CREATE INDEX IF NOT EXISTS idx_assessment_random ON public.assessment_questions(random_seed);
ALTER TABLE public.assessment_questions ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.mock_tests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) NOT NULL,
  status TEXT DEFAULT 'in_progress',
  start_time TIMESTAMPTZ DEFAULT NOW(),
  end_time TIMESTAMPTZ,
  score INT DEFAULT 0,
  total_questions INT NOT NULL,
  correct_count INT DEFAULT 0,
  incorrect_count INT DEFAULT 0,
  unanswered_count INT DEFAULT 0,
  paper_config JSONB,
  question_ids UUID[] NOT NULL,
  user_answers JSONB,
  analytics JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mock_tests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can view their own mock tests" ON public.mock_tests;
CREATE POLICY "Users can view their own mock tests"
  ON public.mock_tests FOR SELECT
  USING (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.friendly_matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  join_code TEXT UNIQUE NOT NULL,
  host_id UUID REFERENCES auth.users(id) NOT NULL,
  opponent_id UUID REFERENCES auth.users(id),
  status TEXT DEFAULT 'waiting',
  question_ids UUID[] NOT NULL,
  paper_config JSONB,
  host_score INT,
  opponent_score INT,
  host_time_taken INT,
  opponent_time_taken INT,
  winner_id UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

ALTER TABLE public.friendly_matches ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can read friendly matches" ON public.friendly_matches;
CREATE POLICY "Anyone can read friendly matches"
  ON public.friendly_matches FOR SELECT
  USING (true);

-- Shared AI usage window tracking table (supports aligned quota controls)
CREATE TABLE IF NOT EXISTS public.ai_usage_windows (
  subject_key TEXT NOT NULL,
  endpoint TEXT NOT NULL,
  window_start TIMESTAMPTZ NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY (subject_key, endpoint, window_start)
);

ALTER TABLE public.ai_usage_windows ENABLE ROW LEVEL SECURITY;
