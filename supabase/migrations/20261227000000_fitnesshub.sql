-- Run once in a new Supabase project. All private records are protected by RLS.
begin;
create schema fitnesshub_private;
revoke all on schema fitnesshub_private from public, anon, authenticated;
grant usage on schema fitnesshub_private to authenticated;

-- Validate the JSON workout/plan snapshots at database level, not only in the UI.
create function fitnesshub_private.valid_sets(value jsonb, is_plan boolean)
returns boolean language plpgsql immutable set search_path = '' as $$
declare item jsonb; reps numeric; weight numeric; n numeric; total numeric := 0;
begin
  if value is null or jsonb_typeof(value) <> 'array' then return false; end if;
  if is_plan and (jsonb_array_length(value) < 1 or jsonb_array_length(value) > 40) then return false; end if;
  if not is_plan and jsonb_array_length(value) > 100 then return false; end if;
  for item in select x from jsonb_array_elements(value) as t(x) loop
    if jsonb_typeof(item) <> 'object'
      or jsonb_typeof(item->'exercise') is distinct from 'string'
      or char_length(btrim(item->>'exercise')) not between 1 and 100
      or jsonb_typeof(item->'reps') is distinct from 'number'
      or jsonb_typeof(item->'weight') is distinct from 'number'
      then return false; end if;
    reps := (item->>'reps')::numeric;
    weight := (item->>'weight')::numeric;
    if reps <> trunc(reps) or reps not between 1 and 1000 or weight not between 0 and 1500 then return false; end if;
    if is_plan then
      if jsonb_typeof(item->'sets') is distinct from 'number' then return false; end if;
      n := (item->>'sets')::numeric;
      if n <> trunc(n) or n not between 1 and 30 then return false; end if;
      total := total+n;
    end if;
  end loop;
  return not is_plan or total <= 100;
end;
$$;
revoke all on function fitnesshub_private.valid_sets(jsonb,boolean) from public, anon, authenticated;
grant execute on function fitnesshub_private.valid_sets(jsonb,boolean) to authenticated;

create table public.fh_exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  muscle text not null check (char_length(btrim(muscle)) between 1 and 100),
  created_at timestamptz not null default now()
);
create table public.fh_workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 100),
  kind text not null check (kind in ('strength','cardio','other')),
  day date not null check (day between '0001-01-01'::date and '9999-12-31'::date),
  minutes integer not null check (minutes between 1 and 1440),
  notes text not null default '' check (char_length(notes) <= 4000),
  sets jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  constraint valid_workout_sets check (fitnesshub_private.valid_sets(sets,false)),
  constraint valid_workout_kind check (
    (kind='strength' and jsonb_array_length(sets)>0) or (kind<>'strength' and jsonb_array_length(sets)=0)
  )
);
create table public.fh_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 100),
  description text not null default '' check (char_length(description) <= 4000),
  exercises jsonb not null,
  created_at timestamptz not null default now(),
  constraint valid_plan_exercises check (fitnesshub_private.valid_sets(exercises,true))
);
create table public.fh_personal_activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  color text not null check (color ~ '^#[0-9a-fA-F]{6}$'),
  created_at timestamptz not null default now(),
  unique(id,user_id)
);
create table public.fh_checkins (
  activity_id uuid not null,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day date not null check (day between '0001-01-01'::date and '9999-12-31'::date),
  primary key (activity_id,day),
  foreign key (activity_id,user_id) references public.fh_personal_activities(id,user_id) on delete cascade
);
create index fh_exercises_owner on public.fh_exercises(user_id,name,id);
create index fh_workouts_owner_day on public.fh_workouts(user_id,day desc,created_at desc,id);
create index fh_plans_owner on public.fh_plans(user_id,title,id);
create index fh_personal_owner on public.fh_personal_activities(user_id,created_at,id);
create index fh_checkins_owner on public.fh_checkins(user_id,day,activity_id);

-- Explicit grants and distinct policies for SELECT, INSERT, UPDATE, DELETE.
-- No anonymous access, no TRUNCATE, no permissive public policies.
do $$
declare tab text;
begin
  foreach tab in array array['fh_exercises','fh_workouts','fh_plans','fh_personal_activities','fh_checkins'] loop
    execute format('alter table public.%I enable row level security',tab);
    execute format('revoke all on table public.%I from public, anon, authenticated',tab);
    execute format('grant select,insert,update,delete on table public.%I to authenticated',tab);
    execute format('create policy own_select on public.%I for select to authenticated using ((select auth.uid())=user_id)',tab);
    execute format('create policy own_insert on public.%I for insert to authenticated with check ((select auth.uid())=user_id)',tab);
    execute format('create policy own_update on public.%I for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id)',tab);
    execute format('create policy own_delete on public.%I for delete to authenticated using ((select auth.uid())=user_id)',tab);
  end loop;
end$$;

-- Grant only necessary operations for immutable daily check-ins.
-- A client may insert/delete but not change the owner or date of an existing row.
revoke update on public.fh_checkins from authenticated;
drop policy own_update on public.fh_checkins;
-- Starter exercise list, generated once per newly registered account.
create function fitnesshub_private.seed_exercises() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.fh_exercises(user_id,name,muscle) values
    (new.id,'Bankdrücken','Brust'),(new.id,'Kniebeuge','Beine'),
    (new.id,'Kreuzheben','Rücken'),(new.id,'Klimmzüge','Rücken'),
    (new.id,'Schulterdrücken','Schulter');
  return new;
end;
$$;
revoke all on function fitnesshub_private.seed_exercises() from public, anon, authenticated;
create trigger fitnesshub_seed_exercises after insert on auth.users
for each row execute function fitnesshub_private.seed_exercises();
commit;
