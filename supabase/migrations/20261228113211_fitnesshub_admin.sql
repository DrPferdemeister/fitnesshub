begin;
create table public.fh_app_settings (
 id integer primary key check(id=1),
 default_profile_visibility text not null default 'private' check(default_profile_visibility in ('private','public')),
 community_enabled boolean not null default true,
 registration_enabled boolean not null default true,
 default_comparison_days integer not null default 30 check(default_comparison_days in (7,30,90)),
 announcement text not null default '' check(char_length(announcement)<=250)
);
insert into public.fh_app_settings(id) values(1);
alter table public.fh_app_settings enable row level security;
revoke all on public.fh_app_settings from public,anon,authenticated;
grant select on public.fh_app_settings to anon,authenticated;
create policy settings_read on public.fh_app_settings for select to anon,authenticated using(true);
create table fitnesshub_private.admins (
 user_id uuid primary key references auth.users(id) on delete cascade
);
create table fitnesshub_private.admin_audit (
 id bigint generated always as identity primary key,
 created_at timestamptz not null default now(), actor_id uuid, action text not null, target_id uuid, details jsonb not null default '{}'::jsonb
);
alter table fitnesshub_private.admins enable row level security;
alter table fitnesshub_private.admin_audit enable row level security;
revoke all on fitnesshub_private.admins,fitnesshub_private.admin_audit from public,anon,authenticated;
create function fitnesshub_private.is_admin() returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from fitnesshub_private.admins where user_id=auth.uid())
$$;
create function public.fh_is_admin() returns boolean language sql stable security invoker set search_path='' as $$
 select fitnesshub_private.is_admin()
$$;
create function fitnesshub_private.admin_dashboard(query_text text, page_offset integer) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not fitnesshub_private.is_admin() then raise exception 'Admin required' using errcode='42501'; end if;
 return jsonb_build_object(
 'users_total',(select count(*) from auth.users),
 'public_total',(select count(*) from public.fh_profiles where is_public),
 'admins_total',(select count(*) from fitnesshub_private.admins),
 'matching',(select count(*) from auth.users u left join public.fh_profiles p on p.user_id=u.id where position(lower(coalesce(query_text,'')) in lower(concat_ws(' ',u.email,p.display_name)))>0 or coalesce(query_text,'')=''),
 'users',coalesce((select jsonb_agg(to_jsonb(x)) from (
 select u.id,u.email,u.created_at,u.last_sign_in_at,p.display_name,coalesce(p.is_public,false) as is_public,
 exists(select 1 from fitnesshub_private.admins a where a.user_id=u.id) as is_admin
 from auth.users u left join public.fh_profiles p on p.user_id=u.id
 where position(lower(coalesce(query_text,'')) in lower(concat_ws(' ',u.email,p.display_name)))>0 or coalesce(query_text,'')=''
 order by u.created_at desc,u.id limit 50 offset greatest(coalesce(page_offset,0),0)
 ) x),'[]'::jsonb),
 'logs',coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
 select created_at,actor_id,action,target_id,details from fitnesshub_private.admin_audit order by created_at desc,id desc limit 100
 ) x),'[]'::jsonb),
 'auth_logs',coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
 select created_at, left(payload->>'action',80) as action from auth.audit_log_entries
 where payload->>'action' is not null order by created_at desc limit 100
 ) x),'[]'::jsonb));
end $$;
create function fitnesshub_private.admin_save_settings(visibility text, community boolean, registration boolean, comparison_days integer, banner text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not fitnesshub_private.is_admin() then raise exception 'Admin required' using errcode='42501'; end if;
 update public.fh_app_settings set default_profile_visibility=visibility,community_enabled=community,registration_enabled=registration,default_comparison_days=comparison_days,announcement=banner where id=1;
 insert into fitnesshub_private.admin_audit(actor_id,action,details) values(auth.uid(),'settings_updated',jsonb_build_object('default_visibility',visibility,'community',community,'registration',registration,'comparison_days',comparison_days,'announcement_changed',true));
end $$;
create function fitnesshub_private.admin_set_role(target_user uuid, enabled boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 perform pg_advisory_xact_lock(73651231);
 if not fitnesshub_private.is_admin() then raise exception 'Admin required' using errcode='42501'; end if;
 if target_user=auth.uid() or enabled is null then raise exception 'Cannot change own admin role' using errcode='22023'; end if;
 if not exists(select 1 from auth.users where id=target_user) then raise exception 'User not found'; end if;
 if enabled then insert into fitnesshub_private.admins values(target_user) on conflict do nothing;
 else delete from fitnesshub_private.admins where user_id=target_user; end if;
 insert into fitnesshub_private.admin_audit(actor_id,action,target_id) values(auth.uid(),case when enabled then 'admin_granted' else 'admin_revoked' end,target_user);
end $$;
create function fitnesshub_private.admin_hide_profile(target_user uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not fitnesshub_private.is_admin() then raise exception 'Admin required' using errcode='42501'; end if;
 update public.fh_profiles set is_public=false where user_id=target_user and is_public;
 if found then insert into fitnesshub_private.admin_audit(actor_id,action,target_id) values(auth.uid(),'profile_hidden',target_user); end if;
end $$;
create function fitnesshub_private.log_visibility() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if (tg_op='INSERT' and new.is_public) or (tg_op='UPDATE' and old.is_public is distinct from new.is_public) then
 insert into fitnesshub_private.admin_audit(actor_id,action,target_id,details) values(auth.uid(),'profile_visibility_changed',new.user_id,jsonb_build_object('public',new.is_public)); end if;
 return new;
end $$;
create trigger fh_profile_visibility_log after insert or update on public.fh_profiles for each row execute function fitnesshub_private.log_visibility();
create function fitnesshub_private.registration_guard() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not (select registration_enabled from public.fh_app_settings where id=1) then raise exception 'Registration disabled'; end if;
 return new;
end $$;
create trigger fh_registration_guard before insert on auth.users for each row execute function fitnesshub_private.registration_guard();
-- Public RPCs are invokers; all authorization is enforced inside the definer functions.
create function public.fh_admin_dashboard(query_text text default '',page_offset integer default 0) returns jsonb language sql stable security invoker set search_path='' as $$select fitnesshub_private.admin_dashboard(query_text,page_offset)$$;
create function public.fh_admin_save_settings(visibility text,community boolean,registration boolean,comparison_days integer,banner text) returns void language sql security invoker set search_path='' as $$select fitnesshub_private.admin_save_settings(visibility,community,registration,comparison_days,banner)$$;
create function public.fh_admin_set_role(target_user uuid,enabled boolean) returns void language sql security invoker set search_path='' as $$select fitnesshub_private.admin_set_role(target_user,enabled)$$;
create function public.fh_admin_hide_profile(target_user uuid) returns void language sql security invoker set search_path='' as $$select fitnesshub_private.admin_hide_profile(target_user)$$;
revoke all on function public.fh_is_admin() from public,anon,authenticated;
grant execute on function public.fh_is_admin() to authenticated;
revoke all on function public.fh_admin_dashboard(text,integer) from public,anon,authenticated;
grant execute on function public.fh_admin_dashboard(text,integer) to authenticated;
revoke all on function public.fh_admin_save_settings(text,boolean,boolean,integer,text) from public,anon,authenticated;
grant execute on function public.fh_admin_save_settings(text,boolean,boolean,integer,text) to authenticated;
revoke all on function public.fh_admin_set_role(uuid,boolean) from public,anon,authenticated;
grant execute on function public.fh_admin_set_role(uuid,boolean) to authenticated;
revoke all on function public.fh_admin_hide_profile(uuid) from public,anon,authenticated;
grant execute on function public.fh_admin_hide_profile(uuid) to authenticated;
revoke all on function fitnesshub_private.is_admin() from public,anon,authenticated;
grant execute on function fitnesshub_private.is_admin() to authenticated;
revoke all on function fitnesshub_private.admin_dashboard(text,integer) from public,anon,authenticated;
grant execute on function fitnesshub_private.admin_dashboard(text,integer) to authenticated;
revoke all on function fitnesshub_private.admin_save_settings(text,boolean,boolean,integer,text) from public,anon,authenticated;
grant execute on function fitnesshub_private.admin_save_settings(text,boolean,boolean,integer,text) to authenticated;
revoke all on function fitnesshub_private.admin_set_role(uuid,boolean) from public,anon,authenticated;
grant execute on function fitnesshub_private.admin_set_role(uuid,boolean) to authenticated;
revoke all on function fitnesshub_private.admin_hide_profile(uuid) from public,anon,authenticated;
grant execute on function fitnesshub_private.admin_hide_profile(uuid) to authenticated;
revoke all on function fitnesshub_private.log_visibility(), fitnesshub_private.registration_guard() from public,anon,authenticated;
alter policy profile_read on public.fh_profiles using ((select auth.uid())=user_id or (is_public and (select community_enabled from public.fh_app_settings where id=1)));
create or replace function fitnesshub_private.profile_snapshot(target_user uuid, start_day date, end_day date)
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
    where p.user_id=target_user and (p.user_id=viewer or (p.is_public and (select community_enabled from public.fh_app_settings where id=1)));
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
commit;
