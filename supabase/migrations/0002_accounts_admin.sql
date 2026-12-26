-- Roles, suspension, registration control, announcements and admin tools.
-- Admin functions expose account and usage data only: never entries, notes or money records.

alter table public.profiles
  add column role text not null default 'user' check (role in ('user','admin')),
  add column suspended boolean not null default false;
-- Column grants from 0001 do not include role or suspended, so users cannot change them.

create table public.app_settings (
  id boolean primary key default true check (id),
  registration_open boolean not null default true,
  announcement text not null default '' check (char_length(announcement) <= 300)
);
insert into public.app_settings default values;
alter table public.app_settings enable row level security;
create policy app_settings_read on public.app_settings for select to anon, authenticated using (true);
revoke all on public.app_settings from anon, authenticated;
grant select on public.app_settings to anon, authenticated;

create table public.admin_audit (
  id bigint generated always as identity primary key,
  admin_id uuid not null,
  target_id uuid,
  action text not null,
  created_at timestamptz not null default now()
);
alter table public.admin_audit enable row level security;
revoke all on public.admin_audit from anon, authenticated;

-- Create the profile and default activities at sign-up.
create function private.provision(uid uuid, p_name text) returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, username) values (uid, coalesce(nullif(left(btrim(p_name), 40), ''), 'Player')) on conflict do nothing;
end $$;

create or replace function private.uid() returns uuid language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if exists (select 1 from public.profiles where id = auth.uid() and suspended) then raise exception 'This account is suspended.'; end if;
  return auth.uid();
end $$;

create function public.is_active() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and not suspended);
$$;

-- Suspended users keep read access (so they can export) but cannot write.
do $$
declare t text;
begin
  foreach t in array array['activities','weekly_reviews','monthly_reviews','user_targets'] loop
    execute format('create policy %I on public.%I as restrictive for insert to authenticated with check (public.is_active())', t || '_active_i', t);
    execute format('create policy %I on public.%I as restrictive for update to authenticated using (public.is_active())', t || '_active_u', t);
  end loop;
end $$;
create policy profiles_active_u on public.profiles as restrictive for update to authenticated using (public.is_active());

-- A suspended user may still delete their own account.
create or replace function public.delete_account() returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
     and (select count(*) from public.profiles where role = 'admin' and not suspended) <= 1 then
    raise exception 'You are the only admin. Make someone else an admin first.';
  end if;
  delete from auth.users where id = auth.uid();
end $$;

-- Closing registration is enforced in the database, not just hidden in the app.
create function private.check_registration() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not (select registration_open from public.app_settings) then raise exception 'Registration is closed'; end if;
  return new;
end $$;
create trigger levelup_registration before insert on auth.users for each row execute function private.check_registration();

create function private.on_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.provision(new.id, new.raw_user_meta_data ->> 'username');
  return new;
end $$;
create trigger levelup_new_user after insert on auth.users for each row execute function private.on_new_user();

create function private.require_admin() returns uuid language plpgsql stable security definer set search_path = '' as $$
declare me uuid := private.uid();
begin
  if not exists (select 1 from public.profiles where id = me and role = 'admin') then raise exception 'Admins only'; end if;
  return me;
end $$;

create function public.admin_users(p_search text default '', p_offset int default 0)
returns table (id uuid, email text, username text, role text, suspended boolean, joined timestamptz, last_sign_in timestamptz, entries bigint, total bigint)
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return query
    select u.id, u.email::text, coalesce(p.username, ''), coalesce(p.role, 'user'), coalesce(p.suspended, false), u.created_at, u.last_sign_in_at,
      (select count(*) from public.activity_logs l where l.user_id = u.id and l.deleted_at is null), count(*) over ()
    from auth.users u left join public.profiles p on p.id = u.id
    where p_search = '' or strpos(lower(u.email || ' ' || coalesce(p.username,'')), lower(p_search)) > 0
    order by u.created_at desc limit 25 offset greatest(p_offset, 0);
end $$;

create function public.admin_stats() returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'users', (select count(*) from auth.users),
    'new_7d', (select count(*) from auth.users where created_at > now() - interval '7 days'),
    'active_7d', (select count(distinct user_id) from public.activity_logs where created_at > now() - interval '7 days'),
    'suspended', (select count(*) from public.profiles where suspended),
    'entries', (select count(*) from public.activity_logs where deleted_at is null));
end $$;

create function public.admin_update_user(p_user uuid, p_action text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.require_admin();
begin
  if p_user = me then raise exception 'You cannot change your own account here.'; end if;
  if not exists (select 1 from auth.users where id = p_user) then raise exception 'User not found'; end if;
  perform private.provision(p_user, '');
  case p_action
    when 'suspend' then update public.profiles set suspended = true where id = p_user;
    when 'restore' then update public.profiles set suspended = false where id = p_user;
    when 'make_admin' then update public.profiles set role = 'admin' where id = p_user;
    when 'remove_admin' then update public.profiles set role = 'user' where id = p_user;
    when 'delete' then delete from auth.users where id = p_user;
    else raise exception 'Unknown action';
  end case;
  insert into public.admin_audit (admin_id, target_id, action) values (me, p_user, p_action);
end $$;

create function public.admin_save_settings(p_open boolean, p_announcement text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.require_admin();
begin
  update public.app_settings set registration_open = p_open, announcement = left(coalesce(p_announcement,''), 300) where id;
  insert into public.admin_audit (admin_id, action) values (me, case when p_open then 'settings: registration open' else 'settings: registration closed' end);
end $$;

revoke execute on function public.is_active(), public.admin_users(text,int), public.admin_stats(), public.admin_update_user(uuid,text),
  public.admin_save_settings(boolean,text) from public, anon;
grant execute on function public.is_active(), public.admin_users(text,int), public.admin_stats(), public.admin_update_user(uuid,text),
  public.admin_save_settings(boolean,text) to authenticated;

-- Accounts that existed before this migration.
select private.provision(id, '') from auth.users;
