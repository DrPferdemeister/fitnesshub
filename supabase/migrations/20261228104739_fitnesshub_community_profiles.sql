-- Opt-in community profiles. Existing fitness tables and RLS remain unchanged.
begin;
create table public.fh_profiles (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 80),
  is_public boolean not null default false
);
alter table public.fh_profiles enable row level security;
revoke all on public.fh_profiles from public, anon, authenticated;
grant select on public.fh_profiles to authenticated;
grant insert (user_id,display_name,is_public), update (display_name,is_public) on public.fh_profiles to authenticated;
create policy profile_read on public.fh_profiles for select to authenticated
  using ((select auth.uid())=user_id or is_public);
create policy profile_insert on public.fh_profiles for insert to authenticated
  with check ((select auth.uid())=user_id);
create policy profile_update on public.fh_profiles for update to authenticated
  using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create index fh_profiles_public_name on public.fh_profiles(display_name,user_id) where is_public;

-- This private definer reads only an explicitly allowed user's shareable fields.
-- It deliberately does not return email, workout titles, notes, sets, plans or exercises.
-- All caller authorization is checked before any data is returned.
create function fitnesshub_private.profile_snapshot(target_user uuid, start_day date, end_day date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare viewer uuid := auth.uid(); profile public.fh_profiles%rowtype; result jsonb;
begin
  if viewer is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if target_user is null or start_day is null or end_day is null
    or not isfinite(start_day) or not isfinite(end_day)
    or start_day < date '0001-01-01' or end_day > date '9999-12-31'
    or end_day < start_day or end_day-start_day > 365
    then raise exception 'Invalid date range' using errcode='22023'; end if;
  select p.* into profile from public.fh_profiles p
    where p.user_id=target_user and (p.user_id=viewer or p.is_public);
  if not found then raise exception 'Profile not available' using errcode='42501'; end if;
  with checkins as (
    select c.activity_id,c.day from public.fh_checkins c
    where c.user_id=target_user and c.day between start_day and end_day
  ), workouts as (
    select w.day,w.kind,w.minutes from public.fh_workouts w
    where w.user_id=target_user and w.day between start_day and end_day
  ), workout_days as (
    select day,kind,count(*) as count,sum(minutes) as minutes from workouts group by day,kind
  ), active_days as (
    select day from checkins union select day from workouts
  )
  select jsonb_build_object(
    'profile',jsonb_build_object('user_id',profile.user_id,'display_name',profile.display_name,'is_public',profile.is_public),
    'stats',jsonb_build_object(
      'active_days',(select count(*) from active_days),
      'checkins',(select count(*) from checkins),
      'workouts',(select count(*) from workouts),
      'training_minutes',coalesce((select sum(minutes) from workouts),0)),
    'activities',coalesce((
      select jsonb_agg(jsonb_build_object('id',a.id,'name',a.name,'color',a.color,
        'checkins',coalesce((select jsonb_agg(c.day order by c.day) from checkins c where c.activity_id=a.id),'[]'::jsonb))
        order by a.created_at,a.id)
      from public.fh_personal_activities a where a.user_id=target_user),'[]'::jsonb),
    'workout_days',coalesce((select jsonb_agg(jsonb_build_object('day',w.day,'kind',w.kind,'count',w.count,'minutes',w.minutes)
      order by w.day,w.kind) from workout_days w),'[]'::jsonb)
  ) into result;
  return result;
end;
$$;
revoke all on function fitnesshub_private.profile_snapshot(uuid,date,date) from public, anon, authenticated;
grant execute on function fitnesshub_private.profile_snapshot(uuid,date,date) to authenticated;

-- PostgREST invokes an invoker wrapper in its exposed public schema.
create function public.fh_profile_snapshot(target_user uuid, start_day date, end_day date)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select fitnesshub_private.profile_snapshot(target_user,start_day,end_day);
$$;
revoke all on function public.fh_profile_snapshot(uuid,date,date) from public, anon, authenticated;
grant execute on function public.fh_profile_snapshot(uuid,date,date) to authenticated;
commit;
