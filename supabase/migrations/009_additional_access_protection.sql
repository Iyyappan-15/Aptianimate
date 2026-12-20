-- Proposed Migration: 009 — Additional Access Protection (FOR REVIEW — DO NOT APPLY YET)
-- Tightens legacy policies on public.aptitude_questions and public.player_analytics
-- when those tables exist, without breaking backend service_role grading or admin management.
begin;

do $$ begin
  if to_regclass('public.aptitude_questions') is not null then
    alter table public.aptitude_questions enable row level security;
    revoke all on public.aptitude_questions from public, anon, authenticated;
    grant select (id, company, assessment, section, topic, difficulty, question, options, created_at)
      on public.aptitude_questions to anon, authenticated;
    grant insert, update, delete on public.aptitude_questions to authenticated;

    drop policy if exists "Allow public read access" on public.aptitude_questions;
    create policy "Allow public read access"
      on public.aptitude_questions for select to anon, authenticated
      using (true);

    drop policy if exists "Allow public insert access" on public.aptitude_questions;
    drop policy if exists "Admins can insert aptitude questions" on public.aptitude_questions;
    create policy "Admins can insert aptitude questions"
      on public.aptitude_questions for insert to authenticated
      with check (public.is_admin());

    drop policy if exists "Admins can update aptitude questions" on public.aptitude_questions;
    create policy "Admins can update aptitude questions"
      on public.aptitude_questions for update to authenticated
      using (public.is_admin()) with check (public.is_admin());

    drop policy if exists "Admins can delete aptitude questions" on public.aptitude_questions;
    create policy "Admins can delete aptitude questions"
      on public.aptitude_questions for delete to authenticated
      using (public.is_admin());
  end if;

  if to_regclass('public.player_analytics') is not null then
    alter table public.player_analytics enable row level security;
    revoke all on public.player_analytics from public, anon, authenticated;
    grant select on public.player_analytics to authenticated;

    drop policy if exists "Users can view any player analytics" on public.player_analytics;
    drop policy if exists "Users can view own player analytics" on public.player_analytics;
    create policy "Users can view own player analytics"
      on public.player_analytics for select to authenticated
      using ((player_id = auth.uid() and public.app_active()) or public.is_admin());
  end if;
end $$;

commit;
