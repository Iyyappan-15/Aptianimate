-- Apply after 001–004, in staging first. Keep app_private outside Data API.
begin;
create schema if not exists app_private;
revoke all on schema app_private from public,anon,authenticated;
create table if not exists app_private.audit(
 id bigint generated always as identity primary key, at timestamptz default now(),
 actor uuid, target uuid, action text not null);
create table if not exists app_private.deletion_requests(
 requester uuid primary key references auth.users on delete cascade, requested_at timestamptz default now());
revoke all on all tables in schema app_private from public,anon,authenticated;
alter table public.profiles add column if not exists suspended boolean not null default false;

create or replace function public.account_enabled(actor uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select not exists(select 1 from public.profiles where id=actor and suspended)
$$;
revoke all on function public.account_enabled(uuid) from public,anon,authenticated;
grant execute on function public.account_enabled(uuid) to service_role;

create or replace function public.app_active() returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and public.account_enabled(auth.uid())
$$;
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles where id=auth.uid() and not suspended and role in ('admin','super_admin'))
$$;
create or replace function public.app_owner() returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles where id=auth.uid() and not suspended and role='super_admin')
$$;
revoke all on function public.app_active(),public.app_owner(),public.is_admin() from public;
grant execute on function public.app_active(),public.app_owner(),public.is_admin() to anon,authenticated;

create or replace function public.set_account_suspended(target uuid, paused boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin() or target=auth.uid() or paused is null then raise exception 'Forbidden'; end if;
 update public.profiles set suspended=paused where id=target and role='user';
 if not found then raise exception 'Only ordinary accounts may be suspended'; end if;
 insert into app_private.audit(actor,target,action) values(auth.uid(),target,case when paused then 'suspend' else 'restore' end);
end $$;
create or replace function public.request_account_deletion() returns void
language plpgsql security definer set search_path='' as $$
begin
 if not public.app_active() or public.is_admin() then raise exception 'Contact support'; end if;
 insert into app_private.deletion_requests(requester) values(auth.uid()) on conflict do nothing;
 if found then insert into app_private.audit(actor,action) values(auth.uid(),'deletion request'); end if;
end $$;
revoke all on function public.set_account_suspended(uuid,boolean),public.request_account_deletion() from public,anon;
grant execute on function public.set_account_suspended(uuid,boolean),public.request_account_deletion() to authenticated;

-- Limit the actual writable fields even if a historical RLS policy also exists.
revoke all on public.profiles from public,anon,authenticated;
grant select,insert(id,username,full_name,avatar_url),update(username,full_name,avatar_url) on public.profiles to authenticated;
drop policy if exists "Profiles are publicly viewable" on public.profiles;
drop policy if exists "Admins can update any profile" on public.profiles;
drop policy if exists "Admins can delete any profile" on public.profiles;
drop policy if exists profile_scope on public.profiles;
create policy profile_scope on public.profiles as restrictive for select to authenticated using(id=auth.uid() or public.is_admin());
drop policy if exists profile_read on public.profiles;
create policy profile_read on public.profiles for select to authenticated using(id=auth.uid() or public.is_admin());
drop policy if exists profile_edit on public.profiles;
create policy profile_edit on public.profiles as restrictive for update to authenticated using(id=auth.uid() and public.app_active()) with check(id=auth.uid() and public.app_active());
drop policy if exists profile_create on public.profiles;
create policy profile_create on public.profiles as restrictive for insert to authenticated with check(id=auth.uid() and role='user' and not suspended);
drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile" on public.profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid());
drop policy if exists settings_owner on public.system_settings;
create policy settings_owner on public.system_settings as restrictive for update using(public.app_owner());
revoke insert,delete,truncate on public.system_settings from public,anon,authenticated;

create or replace view public.learner_directory as
 select id,username,avatar_url from public.profiles where not suspended;
revoke all on public.learner_directory from public,anon,authenticated;
grant select on public.learner_directory to authenticated;

drop policy if exists "Anyone can read friendly matches" on public.friendly_matches;
drop policy if exists participant_only on public.friendly_matches;
create policy participant_only on public.friendly_matches as restrictive for all using(auth.uid() in(host_id,opponent_id) and public.app_active());
drop policy if exists participant_read on public.friendly_matches;
create policy participant_read on public.friendly_matches for select to authenticated using(auth.uid() in(host_id,opponent_id));
revoke all on public.friendly_matches from public,anon,authenticated;
grant select,delete on public.friendly_matches to authenticated;
drop policy if exists leave_waiting on public.friendly_matches;
create policy leave_waiting on public.friendly_matches for delete to authenticated using(host_id=auth.uid() and opponent_id is null and status in ('waiting','waiting_global'));
drop policy if exists waiting_only on public.friendly_matches;
create policy waiting_only on public.friendly_matches as restrictive for delete using(host_id=auth.uid() and opponent_id is null and status in ('waiting','waiting_global'));

do $$ declare tab text;
begin
 foreach tab in array array['bookmarks','question_bookmarks','topic_progress','roadmap_progress','daily_activity','practice_sessions','mock_tests'] loop
  execute format('drop policy if exists private_scope on public.%I',tab);
  execute format('create policy private_scope on public.%I as restrictive for all using(user_id=auth.uid() and public.app_active())',tab);
 end loop;
end $$;
revoke all on public.ai_usage_windows from public,anon,authenticated;
create or replace function public.reserve_ai_usage(subject text,kind text,allowance int,cap int) returns boolean
language plpgsql security definer set search_path='' as $$
declare day_start timestamptz:=date_trunc('day',now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
begin
 if allowance<=0 or cap<=0 or kind not in ('text','image','resume','meeting') then return false; end if;
 perform pg_advisory_xact_lock(15935247);
 if exists(select 1 from public.ai_usage_windows where window_start=day_start and
 ((subject_key='global' and endpoint='all' and request_count>=cap) or
 (subject_key=subject and endpoint=kind and request_count>=allowance))) then return false; end if;
 insert into public.ai_usage_windows as w(subject_key,endpoint,window_start,request_count)
 values('global','all',day_start,1),(subject,kind,day_start,1)
 on conflict(subject_key,endpoint,window_start) do update set request_count=w.request_count+1,updated_at=now();
 return true;
end $$;
revoke all on function public.reserve_ai_usage(text,text,int,int) from public,anon,authenticated;
grant execute on function public.reserve_ai_usage(text,text,int,int) to service_role;
commit;
