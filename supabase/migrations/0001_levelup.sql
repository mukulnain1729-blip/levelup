-- LEVELUP schema. XP, logs, progress and achievements are written ONLY by the functions below.

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null default 'Player' check (char_length(username) between 1 and 40),
  bio text not null default '' check (char_length(bio) <= 300),
  currency text not null default 'INR' check (currency ~ '^[A-Z]{3}$'),
  thresholds int[] not null default '{0,100,250,450,700,1000,1400,1900,2500,3200}',
  daily_caps jsonb not null default '{"strength":60,"studies":60,"thinking":60,"impulse":60,"fight":60,"money":60}'::jsonb,
  weekly_targets jsonb not null default '{"strength":60,"studies":60,"thinking":60,"impulse":60,"fight":60,"money":60}'::jsonb,
  active_days_target int not null default 5 check (active_days_target between 1 and 7),
  money_milestone numeric not null default 10000 check (money_milestone >= 0),
  notify_levelup boolean not null default true,
  notify_review boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.dimensions (id text primary key, name text not null);
insert into public.dimensions values ('strength','Strength'),('studies','Studies'),('thinking','Critical Thinking'),
  ('impulse','Impulse Control'),('fight','Fight'),('money','Money');

create table public.activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  dimension_id text not null references public.dimensions(id),
  key text,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  xp int not null check (xp between 0 and 100),
  max_per_day int not null default 1 check (max_per_day between 1 and 24),
  requires_pr boolean not null default false,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, key)
);

create table public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  activity_id uuid not null,
  dimension_id text not null references public.dimensions(id),
  activity_name text not null,
  occurred_on date not null,
  notes text not null default '' check (char_length(notes) <= 1000),
  xp_awarded int not null check (xp_awarded >= 0),
  request_id uuid not null,
  replaces uuid references public.activity_logs(id) on delete cascade,
  deleted_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  unique (user_id, request_id),
  foreign key (activity_id, user_id) references public.activities(id, user_id) on delete cascade
);
create index on public.activity_logs (user_id, occurred_on);

create table public.xp_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  dimension_id text not null references public.dimensions(id),
  log_id uuid not null references public.activity_logs(id) on delete cascade,
  amount int not null,
  kind text not null check ((kind = 'award' and amount > 0) or (kind = 'reversal' and amount < 0)),
  description text not null,
  occurred_on date not null,
  created_at timestamptz not null default clock_timestamp(),
  unique (log_id, kind)
);
create index on public.xp_transactions (user_id, occurred_on);

create table public.progress_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  dimension_id text not null references public.dimensions(id),
  log_id uuid references public.activity_logs(id) on delete cascade,
  occurred_on date not null,
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 8000),
  deleted_at timestamptz,
  created_at timestamptz not null default clock_timestamp()
);
create index on public.progress_records (user_id, dimension_id, occurred_on);

create table public.weekly_reviews (
  user_id uuid not null references auth.users(id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  achievement text not null default '' check (char_length(achievement) <= 1000),
  weakness text not null default '' check (char_length(weakness) <= 1000),
  lesson text not null default '' check (char_length(lesson) <= 1000),
  improve text not null default '' check (char_length(improve) <= 1000),
  updated_at timestamptz not null default now(),
  primary key (user_id, week_start)
);
create table public.monthly_reviews (
  user_id uuid not null references auth.users(id) on delete cascade,
  month text not null check (month ~ '^[0-9]{4}-[0-9]{2}$'),
  notes text not null default '' check (char_length(notes) <= 2000),
  updated_at timestamptz not null default now(),
  primary key (user_id, month)
);
create table public.user_targets (
  user_id uuid not null references auth.users(id) on delete cascade,
  week_start date not null,
  dimension_id text not null references public.dimensions(id),
  xp int not null check (xp between 0 and 5000),
  primary key (user_id, week_start, dimension_id)
);
create table public.achievements (id text primary key, name text not null);
insert into public.achievements values
  ('xp_100','First 100 XP'),
  ('level_up','First level-up'),
  ('weeks_7','Seven active weeks'),
  ('study_100','100 study hours'),
  ('first_pr','First strength record'),
  ('combat_20','20 combat sessions'),
  ('paid_project','First paid project'),
  ('money_goal','First financial milestone');
create table public.user_achievements (
  user_id uuid not null references auth.users(id) on delete cascade,
  achievement_id text not null references public.achievements(id),
  unlocked_at timestamptz not null default now(),
  primary key (user_id, achievement_id)
);

create view public.xp_balances with (security_invoker = true) as
  select user_id, dimension_id, sum(amount)::int as xp from public.xp_transactions group by user_id, dimension_id;

-- Row Level Security
alter table public.profiles enable row level security;
create policy profiles_select on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy profiles_update on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
alter table public.dimensions enable row level security;
create policy dimensions_read on public.dimensions for select to authenticated using (true);
alter table public.achievements enable row level security;
create policy achievements_read on public.achievements for select to authenticated using (true);
alter table public.activities enable row level security;
create policy activities_select on public.activities for select to authenticated using (user_id = (select auth.uid()));
alter table public.activity_logs enable row level security;
create policy activity_logs_select on public.activity_logs for select to authenticated using (user_id = (select auth.uid()));
alter table public.xp_transactions enable row level security;
create policy xp_transactions_select on public.xp_transactions for select to authenticated using (user_id = (select auth.uid()));
alter table public.progress_records enable row level security;
create policy progress_records_select on public.progress_records for select to authenticated using (user_id = (select auth.uid()));
alter table public.weekly_reviews enable row level security;
create policy weekly_reviews_select on public.weekly_reviews for select to authenticated using (user_id = (select auth.uid()));
alter table public.monthly_reviews enable row level security;
create policy monthly_reviews_select on public.monthly_reviews for select to authenticated using (user_id = (select auth.uid()));
alter table public.user_targets enable row level security;
create policy user_targets_select on public.user_targets for select to authenticated using (user_id = (select auth.uid()));
alter table public.user_achievements enable row level security;
create policy user_achievements_select on public.user_achievements for select to authenticated using (user_id = (select auth.uid()));

create policy activities_insert on public.activities for insert to authenticated with check (user_id = (select auth.uid()));
create policy activities_update on public.activities for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy weekly_reviews_insert on public.weekly_reviews for insert to authenticated with check (user_id = (select auth.uid()));
create policy weekly_reviews_update on public.weekly_reviews for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy monthly_reviews_insert on public.monthly_reviews for insert to authenticated with check (user_id = (select auth.uid()));
create policy monthly_reviews_update on public.monthly_reviews for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy user_targets_insert on public.user_targets for insert to authenticated with check (user_id = (select auth.uid()));
create policy user_targets_update on public.user_targets for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Table privileges: start from nothing, then grant the minimum.
revoke all on all tables in schema public from anon, authenticated;
grant select on all tables in schema public to authenticated;
grant update (username, bio, currency, thresholds, daily_caps, weekly_targets, active_days_target, money_milestone, notify_levelup, notify_review)
  on public.profiles to authenticated;
grant insert (user_id, dimension_id, name, xp, max_per_day, archived) on public.activities to authenticated;
grant update (name, xp, max_per_day, archived) on public.activities to authenticated;
grant insert, update on public.weekly_reviews, public.monthly_reviews, public.user_targets to authenticated;

create function public.validate_profile() returns trigger language plpgsql set search_path = '' as $$
declare k text; i int; v jsonb;
begin
  if coalesce(array_length(new.thresholds,1),0) not between 2 and 100 or new.thresholds[1] <> 0 then
    raise exception 'Level thresholds must start at 0 and have 2 to 100 entries';
  end if;
  for i in 2..array_length(new.thresholds,1) loop
    if new.thresholds[i] is null or new.thresholds[i] <= new.thresholds[i-1] or new.thresholds[i] > 10000000 then
      raise exception 'Level thresholds must increase';
    end if;
  end loop;
  foreach k in array array['strength','studies','thinking','impulse','fight','money'] loop
    v := new.daily_caps -> k;
    if v is null or jsonb_typeof(v) <> 'number' or (v #>> '{}')::numeric not between 0 and 300 or (v #>> '{}')::numeric % 1 <> 0 then
      raise exception 'Daily XP caps must be whole numbers from 0 to 300';
    end if;
    v := new.weekly_targets -> k;
    if v is null or jsonb_typeof(v) <> 'number' or (v #>> '{}')::numeric not between 0 and 5000 then
      raise exception 'Weekly targets must be from 0 to 5000';
    end if;
  end loop;
  return new;
end $$;
create trigger validate_profile before insert or update on public.profiles for each row execute function public.validate_profile();

-- Internal helpers live in a schema the API does not expose.
create schema private;

create function private.uid() returns uuid language plpgsql stable set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  return auth.uid();
end $$;

create function private.check_date(d date) returns void language plpgsql set search_path = '' as $$
begin
  -- one day of slack for time zones ahead of the database clock
  if d is null or d > current_date + 1 or d < current_date - 31 then raise exception 'Pick a date within the last 30 days.'; end if;
end $$;

create function private.clean_data(p_dim text, p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare k text; v jsonb; out jsonb := '{}'; nums text[]; texts text[]; lim numeric; n numeric;
begin
  if p is null or jsonb_typeof(p) = 'null' then return null; end if;
  if jsonb_typeof(p) <> 'object' then raise exception 'Invalid measurements'; end if;
  nums := case p_dim
    when 'strength' then array['weight','reps','bodyweight','chest','waist','arm']
    when 'studies' then array['problems','concepts','score','hours']
    when 'thinking' then array['score','fallacy']
    when 'impulse' then array[]::text[]
    when 'fight' then array['minutes','footwork','defence','conditioning','sparring','composure']
    when 'money' then array['income','savings','expenses','milestones','hours'] end;
  texts := case p_dim
    when 'strength' then array['exercise'] when 'studies' then array['subject','topic']
    when 'thinking' then array['exercise','category','difficulty','observations'] when 'impulse' then array['trigger']
    when 'fight' then array['discipline','techniques','feedback'] when 'money' then array['skill'] end;
  if nums is null then raise exception 'Unknown dimension'; end if;
  for k, v in select * from jsonb_each(p) loop
    if k = any(nums) then
      if jsonb_typeof(v) <> 'number' then raise exception '% must be a number', k; end if;
      n := (v #>> '{}')::numeric;
      lim := case when k in ('fallacy','footwork','defence','conditioning','sparring','composure') then 10
                  when k = 'score' then 100 when k = 'hours' then 16 when k = 'minutes' then 600 else 1000000000 end;
      if n < 0 or n > lim then raise exception '% must be between 0 and %', k, lim; end if;
    elsif k = any(texts) then
      if jsonb_typeof(v) <> 'string' or char_length(v #>> '{}') > 500 then raise exception 'Invalid %', k; end if;
    elsif p_dim = 'impulse' and k = 'followed' then
      if jsonb_typeof(v) <> 'boolean' then raise exception 'Invalid %', k; end if;
      v := to_jsonb(case when v = 'true'::jsonb then 1 else 0 end);
    else
      raise exception 'Unknown measurement %', k;
    end if;
    out := out || jsonb_build_object(k, v);
  end loop;
  return nullif(out, '{}'::jsonb);
end $$;

create function private.refresh_achievements(uid uuid) returns void language sql security definer set search_path = '' as $$
  insert into public.user_achievements (user_id, achievement_id)
  select uid, a.id from (
    select 'xp_100' as id where (select coalesce(sum(amount),0) from public.xp_transactions where user_id = uid) >= 100
    union all select 'level_up' where exists (
      select 1 from public.xp_balances b join public.profiles p on p.id = b.user_id where b.user_id = uid and b.xp >= p.thresholds[2])
    union all select 'weeks_7' where exists (
      select 1 from (
        select w - (row_number() over (order by w))::int * 7 as grp from (
          select distinct date_trunc('week', occurred_on::timestamp)::date as w from public.activity_logs where user_id = uid and deleted_at is null
        ) weeks
      ) g group by grp having count(*) >= 7)
    union all select 'study_100' where (select coalesce(sum((data->>'hours')::numeric),0) from public.progress_records
      where user_id = uid and dimension_id = 'studies' and deleted_at is null) >= 100
    union all select 'first_pr' where exists (
      select 1 from public.progress_records n join public.progress_records o
        on o.user_id = n.user_id and o.dimension_id = 'strength' and o.deleted_at is null
        and lower(btrim(o.data->>'exercise')) = lower(btrim(n.data->>'exercise'))
        and (o.occurred_on, o.created_at) < (n.occurred_on, n.created_at)
      where n.user_id = uid and n.dimension_id = 'strength' and n.deleted_at is null
      group by n.id, n.data
      having bool_and((coalesce((n.data->>'weight')::numeric,0), coalesce((n.data->>'reps')::numeric,0))
                    > (coalesce((o.data->>'weight')::numeric,0), coalesce((o.data->>'reps')::numeric,0))))
    union all select 'combat_20' where (select count(*) from public.activity_logs l join public.activities x on x.id = l.activity_id
      where l.user_id = uid and l.deleted_at is null and x.key = 'combat_training') >= 20
    union all select 'paid_project' where exists (select 1 from public.activity_logs l join public.activities x on x.id = l.activity_id
      where l.user_id = uid and l.deleted_at is null and x.key = 'paid_milestone')
    union all select 'money_goal' where exists (select 1 from public.profiles p where p.id = uid and p.money_milestone > 0 and
      (select coalesce(sum((data->>'income')::numeric),0) from public.progress_records
        where user_id = uid and dimension_id = 'money' and deleted_at is null) >= p.money_milestone)
  ) a on conflict do nothing;
$$;

create function private.reverse_log(uid uuid, p_log uuid, reason text) returns void language plpgsql security definer set search_path = '' as $$
declare l public.activity_logs;
begin
  update public.activity_logs set deleted_at = now() where id = p_log and user_id = uid and deleted_at is null returning * into l;
  if l.id is null then raise exception 'That entry no longer exists.'; end if;
  update public.progress_records set deleted_at = now() where log_id = p_log and user_id = uid;
  if l.xp_awarded > 0 then
    insert into public.xp_transactions (user_id, dimension_id, log_id, amount, kind, description, occurred_on)
    values (uid, l.dimension_id, l.id, -l.xp_awarded, 'reversal', reason || ': ' || l.activity_name, l.occurred_on);
  end if;
end $$;

create function public.ensure_account() returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.uid();
begin
  insert into public.profiles (id) values (uid) on conflict do nothing;
  insert into public.activities (user_id, dimension_id, key, name, xp, max_per_day, requires_pr) values
    (uid,'strength','gym_session','Complete gym session',20,1,false),
    (uid,'strength','beat_record','Beat previous performance record',10,3,true),
    (uid,'studies','study_hour','One focused study hour',10,6,false),
    (uid,'studies','hard_problems','Solve three challenging problems',10,4,false),
    (uid,'studies','mastery_test','Topic mastery assessment',20,2,false),
    (uid,'thinking','reasoning','Reasoning exercise',15,3,false),
    (uid,'thinking','written_analysis','Written analytical exercise',20,2,false),
    (uid,'impulse','checkin','Daily intentionality check-in',10,1,false),
    (uid,'impulse','boundary','Followed a self-defined boundary',10,1,false),
    (uid,'fight','combat_training','Complete combat training',20,2,false),
    (uid,'fight','technique','Improved a technique',10,2,false),
    (uid,'money','earning_hour','One hour of productive earning work',10,8,false),
    (uid,'money','paid_milestone','Paid project milestone',25,3,false)
  on conflict (user_id, key) do nothing;
end $$;

create function public.log_activity(p_activity uuid, p_date date, p_notes text, p_data jsonb, p_request uuid, p_replaces uuid default null)
returns int language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.uid(); a public.activities; prof public.profiles; done int; used int; award int; d jsonb; new_id uuid; ex text;
begin
  -- the profile row lock serialises this user's awards, so caps cannot be raced
  select * into prof from public.profiles where id = uid for update;
  if prof.id is null then raise exception 'Account not initialised'; end if;
  select xp_awarded into done from public.activity_logs where user_id = uid and request_id = p_request;
  if done is not null then return done; end if;
  select * into a from public.activities where id = p_activity and user_id = uid and not archived;
  if a.id is null then raise exception 'Activity not found.'; end if;
  perform private.check_date(p_date);
  if p_replaces is not null then perform private.reverse_log(uid, p_replaces, 'Edited'); end if;
  d := private.clean_data(a.dimension_id, p_data);
  if (select count(*) from public.activity_logs where user_id = uid and activity_id = a.id and occurred_on = p_date and deleted_at is null) >= a.max_per_day then
    raise exception '"%" is limited to % per day. Already logged.', a.name, a.max_per_day;
  end if;
  if a.requires_pr then
    ex := lower(btrim(coalesce(d->>'exercise','')));
    if ex = '' or not coalesce((
      select bool_and((coalesce((d->>'weight')::numeric,0), coalesce((d->>'reps')::numeric,0))
                    > (coalesce((data->>'weight')::numeric,0), coalesce((data->>'reps')::numeric,0)))
      from public.progress_records where user_id = uid and dimension_id = 'strength' and deleted_at is null
        and occurred_on <= p_date and lower(btrim(data->>'exercise')) = ex), false) then
      raise exception 'A record needs an exercise, weight and reps that beat your earlier entries for it.';
    end if;
  end if;
  select coalesce(sum(xp_awarded),0) into used from public.activity_logs
    where user_id = uid and dimension_id = a.dimension_id and occurred_on = p_date and deleted_at is null;
  award := greatest(0, least(a.xp, (prof.daily_caps->>a.dimension_id)::int - used));
  insert into public.activity_logs (user_id, activity_id, dimension_id, activity_name, occurred_on, notes, xp_awarded, request_id, replaces)
  values (uid, a.id, a.dimension_id, a.name, p_date, left(coalesce(p_notes,''),1000), award, p_request, p_replaces) returning id into new_id;
  if award > 0 then
    insert into public.xp_transactions (user_id, dimension_id, log_id, amount, kind, description, occurred_on)
    values (uid, a.dimension_id, new_id, award, 'award', a.name, p_date);
  end if;
  if d is not null then
    insert into public.progress_records (user_id, dimension_id, log_id, occurred_on, data) values (uid, a.dimension_id, new_id, p_date, d);
  end if;
  perform private.refresh_achievements(uid);
  return award;
end $$;

create function public.void_log(p_log uuid) returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.uid();
begin
  perform 1 from public.profiles where id = uid for update;
  perform private.reverse_log(uid, p_log, 'Deleted');
end $$;

create function public.add_progress(p_dim text, p_date date, p_data jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.uid(); d jsonb;
begin
  perform private.check_date(p_date);
  d := private.clean_data(p_dim, p_data);
  if d is null then raise exception 'Enter at least one measurement.'; end if;
  insert into public.progress_records (user_id, dimension_id, occurred_on, data) values (uid, p_dim, p_date, d);
  perform private.refresh_achievements(uid);
end $$;

create function public.void_progress(p_id uuid) returns void language sql security definer set search_path = '' as $$
  update public.progress_records set deleted_at = now() where id = p_id and user_id = private.uid() and deleted_at is null;
$$;

create function public.refresh_achievements_self() returns void language sql security definer set search_path = '' as $$
  select private.refresh_achievements(private.uid());
$$;

create function public.delete_account() returns void language sql security definer set search_path = '' as $$
  delete from auth.users where id = private.uid();
$$;

revoke execute on all functions in schema public from public, anon;
grant execute on function public.ensure_account(), public.log_activity(uuid,date,text,jsonb,uuid,uuid), public.void_log(uuid),
  public.add_progress(text,date,jsonb), public.void_progress(uuid), public.refresh_achievements_self(), public.delete_account() to authenticated;
