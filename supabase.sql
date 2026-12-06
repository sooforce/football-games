-- Football Brain: online tables for leaderboards and head-to-head.
-- Run once in Supabase: SQL Editor > New query > paste all of this > Run.
-- Players can only add rows and read them. Nobody can edit or delete through the app.

create table if not exists public.scores (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  day int not null check (day between 1 and 100000),
  game text not null check (game in ('top10','lineup','hotcold','career','grid','whoami','higherlower')),
  nick text not null check (char_length(nick) between 1 and 16),
  device text not null check (char_length(device) between 8 and 40),
  pts int not null check (pts between 0 and 100),
  won boolean not null default false,
  raw int
);
-- One result per player per daily puzzle (Higher or Lower can be played many times).
create unique index if not exists scores_one_per_day on public.scores (device, game, day) where game <> 'higherlower';
create index if not exists scores_day on public.scores (day);

create table if not exists public.rooms (
  code text primary key check (code ~ '^[A-Z]{4}$'),
  created_at timestamptz not null default now(),
  game text not null check (game in ('top10','lineup','hotcold','career','grid','whoami')),
  puzzle text not null check (char_length(puzzle) <= 20),
  host text not null check (char_length(host) between 1 and 16)
);

create table if not exists public.room_results (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  code text not null references public.rooms(code) on delete cascade,
  device text not null check (char_length(device) between 8 and 40),
  nick text not null check (char_length(nick) between 1 and 16),
  pts int not null check (pts between 0 and 100),
  unique (code, device)
);

alter table public.scores enable row level security;
alter table public.rooms enable row level security;
alter table public.room_results enable row level security;

drop policy if exists "read scores" on public.scores;
drop policy if exists "add scores" on public.scores;
drop policy if exists "read rooms" on public.rooms;
drop policy if exists "add rooms" on public.rooms;
drop policy if exists "read room results" on public.room_results;
drop policy if exists "add room results" on public.room_results;

create policy "read scores" on public.scores for select to anon, authenticated using (true);
create policy "add scores" on public.scores for insert to anon, authenticated with check (true);
create policy "read rooms" on public.rooms for select to anon, authenticated using (true);
create policy "add rooms" on public.rooms for insert to anon, authenticated with check (true);
create policy "read room results" on public.room_results for select to anon, authenticated using (true);
create policy "add room results" on public.room_results for insert to anon, authenticated with check (true);

grant select, insert on public.scores, public.rooms, public.room_results to anon, authenticated;

-- Daily board: each player's best score per game, added up per day.
create or replace view public.best_scores with (security_invoker = true) as
select day, game, device, max(nick) as nick, max(pts) as best
from public.scores
group by day, game, device;

create or replace view public.daily_board with (security_invoker = true) as
select day, device, max(nick) as nick, sum(best) as total, count(*) as games
from public.best_scores
group by day, device;

grant select on public.best_scores, public.daily_board to anon, authenticated;

-- Usage counts (anonymous): visits, games opened, games finished. No names, IPs or locations.
create table if not exists public.events (id bigint generated always as identity primary key, created_at timestamptz not null default now(), day int not null, kind text not null check (kind in ('visit','start','finish')), game text, platform text, device text not null);
alter table public.events enable row level security;
create policy "add events" on public.events for insert to anon, authenticated with check (true);
grant insert on public.events to anon, authenticated;
create or replace view public.usage_daily as select day, count(distinct device) filter (where kind = 'visit') as visitors, count(distinct device) filter (where kind = 'visit' and platform = 'android') as app_visitors, count(*) filter (where kind = 'start') as opens, count(*) filter (where kind = 'finish') as finishes from public.events group by day;
create or replace view public.usage_games as select day, game, count(*) filter (where kind = 'start') as opens, count(*) filter (where kind = 'finish') as finishes, count(distinct device) as players from public.events where game is not null group by day, game;
grant select on public.usage_daily, public.usage_games to anon, authenticated;
-- Read totals with the caller's rights (no security definer views). Event rows hold no personal data.
alter view public.usage_daily set (security_invoker = true);
alter view public.usage_games set (security_invoker = true);
create policy "read events" on public.events for select to anon, authenticated using (true);
grant select on public.events to anon, authenticated;

-- Football Legacy update: new games, friends leagues, live head-to-head, feedback.
alter table public.scores drop constraint if exists scores_game_check;
alter table public.scores add constraint scores_game_check check (game in ('top10','lineup','hotcold','career','grid','whoami','higherlower','transfer','kits','draft','speed','weekly'));
alter table public.rooms drop constraint if exists rooms_game_check;
alter table public.rooms add constraint rooms_game_check check (game in ('top10','lineup','hotcold','career','grid','whoami','transfer','kits','draft'));
drop index if exists public.scores_one_per_day;
create unique index if not exists scores_one_per_day on public.scores (device, game, day) where game not in ('higherlower','speed');
create table if not exists public.leagues (code text primary key, created_at timestamptz not null default now(), name text not null check (char_length(name) between 1 and 24), owner text not null);
create table if not exists public.league_members (id bigint generated always as identity primary key, created_at timestamptz not null default now(), code text not null references public.leagues(code) on delete cascade, device text not null, nick text not null check (char_length(nick) between 1 and 16), unique (code, device));
create table if not exists public.room_live (id bigint generated always as identity primary key, created_at timestamptz not null default now(), code text not null references public.rooms(code) on delete cascade, device text not null, nick text not null, pts int not null check (pts between 0 and 100));
create table if not exists public.feedback (id bigint generated always as identity primary key, created_at timestamptz not null default now(), message text not null check (char_length(message) between 1 and 1000), page text, nick text, device text, platform text, day int);
alter table public.leagues enable row level security;
alter table public.league_members enable row level security;
alter table public.room_live enable row level security;
alter table public.feedback enable row level security;
create policy "read leagues" on public.leagues for select to anon, authenticated using (true);
create policy "add leagues" on public.leagues for insert to anon, authenticated with check (true);
create policy "read league members" on public.league_members for select to anon, authenticated using (true);
create policy "add league members" on public.league_members for insert to anon, authenticated with check (true);
create policy "read room live" on public.room_live for select to anon, authenticated using (true);
create policy "add room live" on public.room_live for insert to anon, authenticated with check (true);
create policy "send feedback" on public.feedback for insert to anon, authenticated with check (true);
grant select, insert on public.leagues, public.league_members, public.room_live to anon, authenticated;
grant insert on public.feedback to anon, authenticated;

-- Football Legacy 2.2: accounts and progress sync, fair play checks, nickname filter, error reports, admin.
-- Every statement is on one line so it pastes cleanly into the mobile SQL editor.
create table if not exists public.progress (user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade, data jsonb not null, updated_at timestamptz not null default now());
alter table public.progress enable row level security;
drop policy if exists "own progress" on public.progress;
create policy "own progress" on public.progress for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.progress to authenticated;
create or replace function public.delete_my_account() returns void language sql security definer set search_path = '' as $$ delete from auth.users where id = auth.uid() $$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
create table if not exists public.admins (email text primary key);
alter table public.admins enable row level security;
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.admins where lower(email) = lower(auth.jwt() ->> 'email')) $$;
create table if not exists public.banned (device text primary key, nick text, created_at timestamptz not null default now());
alter table public.banned enable row level security;
drop policy if exists "admins manage banned" on public.banned;
create policy "admins manage banned" on public.banned for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select, insert, delete on public.banned to authenticated;
create or replace function public.is_banned(d text) returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.banned where device = d) $$;
create or replace function public.nick_ok(n text) returns boolean language sql immutable set search_path = '' as $$ select regexp_replace(translate(lower(coalesce(n, '')), '013457@$', 'oieastas'), '[^a-z]', '', 'g') !~ '(fuck|shit|cunt|bitch|nigg|fag|whore|slut|rape|nazi|hitler|pussy|wank|twat|retard|porn|asshole|bastard|kys|malaka|poust)' $$;
alter table public.scores drop constraint if exists scores_nick_ok;
alter table public.scores add constraint scores_nick_ok check (public.nick_ok(nick)) not valid;
alter table public.room_results drop constraint if exists room_results_nick_ok;
alter table public.room_results add constraint room_results_nick_ok check (public.nick_ok(nick)) not valid;
alter table public.room_live drop constraint if exists room_live_nick_ok;
alter table public.room_live add constraint room_live_nick_ok check (public.nick_ok(nick)) not valid;
alter table public.league_members drop constraint if exists league_members_nick_ok;
alter table public.league_members add constraint league_members_nick_ok check (public.nick_ok(nick)) not valid;
alter table public.rooms drop constraint if exists rooms_host_ok;
alter table public.rooms add constraint rooms_host_ok check (public.nick_ok(host)) not valid;
alter table public.leagues drop constraint if exists leagues_name_ok;
alter table public.leagues add constraint leagues_name_ok check (public.nick_ok(name)) not valid;
create or replace function public.check_score() returns trigger language plpgsql security definer set search_path = '' as $$ declare cur int := (now() at time zone 'utc')::date - date '2026-12-01' + 1; begin if public.is_banned(new.device) then raise exception 'blocked'; end if; if new.game = 'weekly' then if new.day < cur - 14 or new.day > cur + 1 then raise exception 'day out of range'; end if; elsif new.day < cur - 2 or new.day > cur + 1 then raise exception 'day out of range'; end if; if new.game = 'speed' and new.pts % 10 <> 0 then raise exception 'bad score'; end if; if (select count(*) from public.scores where device = new.device and created_at > now() - interval '1 minute') >= 15 then raise exception 'too many scores'; end if; if new.game in ('higherlower', 'speed') and (select count(*) from public.scores where device = new.device and game = new.game and day = new.day) >= 40 then raise exception 'daily limit reached'; end if; return new; end $$;
drop trigger if exists check_score on public.scores;
create trigger check_score before insert on public.scores for each row execute function public.check_score();
create or replace view public.best_scores with (security_invoker = true) as select day, game, device, max(nick) as nick, max(pts) as best from public.scores where not public.is_banned(device) group by day, game, device;
create table if not exists public.errors (id bigint generated always as identity primary key, created_at timestamptz not null default now(), message text not null check (char_length(message) <= 500), stack text check (char_length(stack) <= 2000), page text check (char_length(page) <= 200), version text check (char_length(version) <= 20), platform text check (char_length(platform) <= 20), device text check (char_length(device) <= 40));
alter table public.errors enable row level security;
drop policy if exists "send errors" on public.errors;
drop policy if exists "admins read errors" on public.errors;
drop policy if exists "admins delete errors" on public.errors;
create policy "send errors" on public.errors for insert to anon, authenticated with check (true);
create policy "admins read errors" on public.errors for select to authenticated using (public.is_admin());
create policy "admins delete errors" on public.errors for delete to authenticated using (public.is_admin());
grant insert on public.errors to anon, authenticated;
grant select, delete on public.errors to authenticated;
drop policy if exists "admins read feedback" on public.feedback;
drop policy if exists "admins delete feedback" on public.feedback;
create policy "admins read feedback" on public.feedback for select to authenticated using (public.is_admin());
create policy "admins delete feedback" on public.feedback for delete to authenticated using (public.is_admin());
grant select, delete on public.feedback to authenticated;
create or replace function public.limit_rows() returns trigger language plpgsql security definer set search_path = '' as $$ declare n int; begin execute format('select count(*) from public.%I where device = $1 and created_at > now() - interval ''1 hour''', tg_table_name) into n using new.device; if n >= tg_argv[0]::int then raise exception 'too many, try later'; end if; return new; end $$;
drop trigger if exists limit_feedback on public.feedback;
create trigger limit_feedback before insert on public.feedback for each row execute function public.limit_rows('10');
drop trigger if exists limit_errors on public.errors;
create trigger limit_errors before insert on public.errors for each row execute function public.limit_rows('30');
insert into public.admins (email) values ('footballlegacy.app@gmail.com') on conflict do nothing;

-- Admin network lock: admin data is only served to the admin email AND from approved IP addresses.
delete from public.admins where lower(email) <> 'footballlegacy.app@gmail.com';
create table if not exists public.admin_ips (ip cidr primary key, note text, created_at timestamptz not null default now());
alter table public.admin_ips enable row level security;
create or replace function public.client_ips() returns text[] language plpgsql stable set search_path = '' as $$ declare h json := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::json; begin return array_remove(array[nullif(trim(h ->> 'cf-connecting-ip'), ''), nullif(trim(h ->> 'x-real-ip'), ''), nullif(trim(split_part(h ->> 'x-forwarded-for', ',', 1)), '')], null); end $$;
create or replace function public.ip_allowed() returns boolean language plpgsql stable security definer set search_path = '' as $$ declare a text; ips text[] := public.client_ips(); begin if cardinality(ips) = 0 then return false; end if; foreach a in array ips loop begin if not exists (select 1 from public.admin_ips where a::inet <<= ip) then return false; end if; exception when others then return false; end; end loop; return true; end $$;
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.admins where lower(email) = lower(auth.jwt() ->> 'email')) and public.ip_allowed() $$;
create or replace function public.admin_status() returns json language sql stable security definer set search_path = '' as $$ select case when exists (select 1 from public.admins where lower(email) = lower(auth.jwt() ->> 'email')) then json_build_object('admin', true, 'ip_ok', public.ip_allowed(), 'ips', public.client_ips()) else json_build_object('admin', false) end $$;
revoke execute on function public.admin_status() from public, anon;
grant execute on function public.admin_status() to authenticated;
revoke execute on function public.client_ips() from public, anon;
revoke execute on function public.ip_allowed() from public, anon;
