begin;
-- Keep earlier rows. Fractional negative marking needs decimal points.
alter table public.mock_tests alter column score type numeric using score::numeric;
revoke all on public.mock_tests,public.assessment_questions from public,anon,authenticated;
grant select on public.mock_tests to authenticated;
grant select(id,category,topic,subtopic,difficulty,question,options,estimated_time,company_tags)
 on public.assessment_questions to authenticated;
drop policy if exists assigned_questions on public.assessment_questions;
create policy assigned_questions on public.assessment_questions for select to authenticated using (
 exists(select 1 from public.mock_tests t where assessment_questions.id=any(t.question_ids))
 or exists(select 1 from public.friendly_matches f where assessment_questions.id=any(f.question_ids)));
-- Retire old privileged entry points without dropping functions or existing results.
do $$ declare f regprocedure;
begin
 for f in select oid::regprocedure from pg_proc where pronamespace='public'::regnamespace
 and proname in ('generate_mock_test','submit_mock_test') loop
 execute format('revoke execute on function %s from public,anon,authenticated',f);
 end loop;
end $$;

create or replace function public.start_standard_mock() returns jsonb
language plpgsql security definer set search_path='' as $$
declare t public.mock_tests%rowtype; ids uuid[]; items jsonb;
begin
 if not public.app_active() then raise exception 'Sign in required'; end if;
 perform pg_advisory_xact_lock(hashtextextended('mock:'||auth.uid(),0));
 select * into t from public.mock_tests where user_id=auth.uid() and status='in_progress' and end_time>now()
 order by created_at desc limit 1;
 if not found then
  with pool as (
    select id,case lower(category) when 'quantitative aptitude' then 'quantitative'
      when 'logical reasoning' then 'logical' when 'verbal ability' then 'verbal' else lower(category) end as section
    from public.assessment_questions where status='published' and jsonb_typeof(options)='array' and options ? correct_answer
  ), ranked as (select *,row_number() over(partition by section order by random()) n from pool
    where section in ('quantitative','logical','verbal','technical'))
  select array_agg(id order by section,n) into ids from ranked where n<=15;
  if cardinality(ids) is distinct from 60 then raise exception 'Need 15 published questions per section with exact answer text'; end if;
  insert into public.mock_tests(user_id,end_time,total_questions,question_ids,paper_config)
   values(auth.uid(),now()+interval '60 minutes',60,ids,'{"duration":60,"correctMarks":1,"wrongMarks":0.25}')
   returning * into t;
 end if;
 select jsonb_agg(jsonb_build_object('id',id,'question',question,'options',options,'category',category,'topic',topic,
 'difficulty',difficulty,'subtopic',subtopic,'company_tags',company_tags,'estimated_time',estimated_time)
 order by array_position(t.question_ids,id)) into items from public.assessment_questions where id=any(t.question_ids);
 return jsonb_build_object('test_id',t.id,'expires_at',t.end_time,'questions',items);
end $$;

create or replace function public.grade_standard_mock(p_test_id uuid,p_answers jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare t public.mock_tests%rowtype; answers jsonb; details jsonb; good int; bad int; total int; points numeric;
begin
 if not public.app_active() then raise exception 'Sign in required'; end if;
 select * into t from public.mock_tests where id=p_test_id and user_id=auth.uid() for update;
 if not found or t.status is distinct from 'in_progress' or t.end_time is null
 or statement_timestamp()>t.end_time+interval '10 seconds' then raise exception 'Test unavailable or ended'; end if;
 total:=cardinality(t.question_ids);
 if jsonb_typeof(p_answers) is distinct from 'array' or jsonb_array_length(p_answers)>total then raise exception 'Invalid submission'; end if;
 select coalesce(jsonb_object_agg(a.question_id::text,a.selected_option),'{}') into answers
 from jsonb_to_recordset(p_answers) a(question_id uuid, selected_option text)
 join public.assessment_questions q on q.id=a.question_id
 where q.id=any(t.question_ids) and q.options ? a.selected_option;
 if (select count(*) from jsonb_object_keys(answers))<>jsonb_array_length(p_answers) then raise exception 'Invalid or duplicated response'; end if;
 with marked as (
 select id,correct_answer,case when not(answers ? id::text) then 'skipped'
 when answers->>id::text=correct_answer then 'correct' else 'incorrect' end verdict
 from public.assessment_questions where id=any(t.question_ids))
 select count(*) filter(where verdict='correct'),count(*) filter(where verdict='incorrect'),
 jsonb_agg(jsonb_build_object('question_id',id,'status',verdict,'correct_answer',correct_answer))
 into good,bad,details from marked;
 if jsonb_array_length(details) is distinct from total then raise exception 'Incomplete paper'; end if;
 points:=good-0.25*bad;
 update public.mock_tests set score=points,correct_count=good,incorrect_count=bad,unanswered_count=total-good-bad,
 total_questions=total,status='completed',user_answers=answers,updated_at=now(),
 analytics=jsonb_build_object('accuracy',coalesce(100.0*good/nullif(good+bad,0),0),'detailed_results',details)
 where id=t.id;
 return jsonb_build_object('score',points);
end $$;

create or replace function public.queue_global_match(target uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 update public.friendly_matches set status='waiting_global' where id=target and host_id=auth.uid() and public.app_active()
 and opponent_id is null and status='waiting';
 if not found then raise exception 'Match unavailable'; end if;
end $$;
revoke execute on function public.queue_global_match(uuid),public.start_standard_mock(),public.grade_standard_mock(uuid,jsonb) from public,anon;
grant execute on function public.queue_global_match(uuid),public.start_standard_mock(),public.grade_standard_mock(uuid,jsonb) to authenticated;

-- Scope hosted Realtime broadcast channels and existing result rows when installed.
do $$ begin
 if to_regclass('public.match_results') is not null then
  alter table public.match_results enable row level security;
  revoke all on public.match_results from public,anon,authenticated;
  grant select on public.match_results to authenticated;
  drop policy if exists participants on public.match_results;
  create policy participants on public.match_results as restrictive for select using(exists(select 1 from public.friendly_matches m where m.id=match_id));
  drop policy if exists read_results on public.match_results;
  create policy read_results on public.match_results for select to authenticated using(exists(select 1 from public.friendly_matches m where m.id=match_id));
 end if;
 if to_regclass('realtime.messages') is not null then
  drop policy if exists battle_members on realtime.messages;
  create policy battle_members on realtime.messages for all to authenticated using(
    exists(select 1 from public.friendly_matches m where 'battle:'||m.id::text=realtime.topic()));
  drop policy if exists battle_boundary on realtime.messages;
  create policy battle_boundary on realtime.messages as restrictive for all using(
    realtime.topic() not like 'battle:%' or exists(select 1 from public.friendly_matches m where 'battle:'||m.id::text=realtime.topic()));
 end if;
end $$;
commit;
