begin;
revoke insert,update on public.practice_sessions,public.daily_activity from public,anon,authenticated;
revoke all on public.practice_attempt_batches from public,anon,authenticated;

-- The existing RPCs still perform the atomic writes. Protect dates and ownership.
create or replace function app_private.check_activity() returns trigger language plpgsql set search_path='' as $$
begin
 if auth.uid() is not null and (not public.app_active() or new.user_id<>auth.uid()
 or new.session_date is distinct from timezone('Asia/Kolkata',now())::date
 or new.time_seconds not between 0 and 86400) then raise exception 'Invalid practice session'; end if;
 return new;
end $$;
drop trigger if exists check_activity on public.practice_sessions;
create trigger check_activity before insert on public.practice_sessions for each row execute function app_private.check_activity();

create or replace function app_private.streak(uid uuid) returns int language sql stable security definer set search_path='' as $$
 with dates as (select activity_date, timezone('Asia/Kolkata',now())::date-activity_date as gap
 from public.daily_activity where user_id=uid and (problems_solved>0 or minutes_practiced>0)
 and activity_date<=timezone('Asia/Kolkata',now())::date),
 ordered as (select gap, gap-min(gap) over ()+1-row_number() over(order by gap) missed from dates)
 select coalesce(max(gap)+1-min(gap),0)::int from ordered
 where gap<=365 and missed+(select greatest(min(gap)-1,0) from dates)<=
 coalesce((select least(2,streak_freeze_count) from public.profiles where id=uid),0)
$$;
create or replace function app_private.refresh_rewards() returns trigger language plpgsql security definer set search_path='' as $$
declare uid uuid:=coalesce(new.user_id,old.user_id); n int; earned jsonb;
begin
 n:=app_private.streak(uid);
 select coalesce(jsonb_agg(item||jsonb_build_object('earned_at',timezone('Asia/Kolkata',now())::date)),'[]')
 into earned from jsonb_array_elements('[{"id":"streak_3","days":3,"name":"Just Starting","icon":"🌱","description":"Practiced 3 days in a row","color":"#10b981"},{"id":"streak_7","days":7,"name":"Week Warrior","icon":"⚡","description":"Practiced 7 days in a row","color":"#ef4444","border":"silver"},{"id":"streak_14","days":14,"name":"Fortnight Fighter","icon":"💪","description":"14 consecutive days of practice","color":"#f59e0b"},{"id":"streak_30","days":30,"name":"Month Master","icon":"🔥","description":"30 consecutive days of practice","color":"#7c3aed","border":"gold"},{"id":"streak_60","days":60,"name":"Consistent Scholar","icon":"🎯","description":"60 consecutive days of practice","color":"#06b6d4"},{"id":"streak_100","days":100,"name":"Century Champion","icon":"💎","description":"100 days streak! Legendary Blue Flame unlocked","color":"#2563eb","isLegendary":true},{"id":"streak_365","days":365,"name":"Year Legend","icon":"👑","description":"1 full year of non-stop daily practice","color":"#ec4899","isLegendary":true}]'::jsonb) item
 where (item->>'days')::int<=n and not exists(
 select 1 from public.profiles p,jsonb_array_elements(p.badges) b where p.id=uid and b->>'id'=item->>'id');
 update public.profiles set current_streak=n,longest_streak_ever=greatest(longest_streak_ever,n),
 badges=coalesce(badges,'[]')||earned where id=uid;
 return null;
end $$;
drop trigger if exists refresh_rewards on public.daily_activity;
create trigger refresh_rewards after insert or update or delete on public.daily_activity for each row execute function app_private.refresh_rewards();

create or replace function public.practice_board(weekly boolean) returns jsonb language sql stable security definer set search_path='' as $$
 with week as (select user_id,count(*) filter(where problems_solved>0) as days,sum(problems_solved) as problems
 from public.daily_activity where activity_date>=date_trunc('week',timezone('Asia/Kolkata',now()))::date group by user_id),
 board as (select p.id,p.username,p.avatar_url,p.badges,case when weekly then w.days else app_private.streak(p.id) end as streak,
 coalesce(w.problems,0) as problems_this_week from public.profiles p left join week w on w.user_id=p.id where not p.suspended),
 top_rows as (select * from board where streak>0 order by streak desc,problems_this_week desc,id limit 50)
 select coalesce(jsonb_agg(top_rows order by streak desc,problems_this_week desc,id),'[]') from top_rows
$$;
revoke all on function public.practice_board(boolean) from public;
grant execute on function public.practice_board(boolean) to authenticated,anon;

create or replace function public.complete_daily_challenge(p_activity_date date default timezone('Asia/Kolkata',now())::date)
returns jsonb language plpgsql security definer set search_path='' as $$
declare freezes int; previously boolean;
begin
 if not public.app_active() or p_activity_date is distinct from timezone('Asia/Kolkata',now())::date
 or (select count(distinct question_id) from public.practice_sessions where user_id=auth.uid() and session_date=p_activity_date
 and topic='Daily Challenge')<5 then raise exception 'Finish today’s challenge first'; end if;
 update public.profiles set streak_freeze_count=least(2,coalesce(streak_freeze_count,0)+1),daily_challenge_last_date=p_activity_date
 where id=auth.uid() and daily_challenge_last_date is distinct from p_activity_date returning streak_freeze_count into freezes;
 previously:=not found;
 if previously then select streak_freeze_count into freezes from public.profiles where id=auth.uid(); end if;
 return jsonb_build_object('alreadyCompleted',previously,'streakFreezeCount',freezes);
end $$;
do $$ declare f regprocedure;
begin
 for f in select oid::regprocedure from pg_proc where pronamespace='public'::regnamespace
 and proname in ('record_practice_attempt','record_bulk_practice_attempts','complete_daily_challenge') loop
 execute format('revoke execute on function %s from public,anon',f);
 execute format('grant execute on function %s to authenticated',f);
 end loop;
end $$;
commit;
