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

-- Admin 2: private usage stats, one-at-a-time deletes, admin log and email alerts, league moderation.
drop policy if exists "read events" on public.events;
drop policy if exists "admins read events" on public.events;
create policy "admins read events" on public.events for select to authenticated using ((select public.is_admin()));
revoke select on public.events, public.usage_daily, public.usage_games from anon;
grant select on public.events, public.usage_daily, public.usage_games to authenticated;
create or replace function public.one_row_deletes() returns trigger language plpgsql set search_path = '' as $$ begin if current_user in ('anon', 'authenticated') and (select count(*) from old_rows) > 1 then raise exception 'delete one item at a time'; end if; return null; end $$;
drop trigger if exists one_row_delete on public.feedback;
create trigger one_row_delete after delete on public.feedback referencing old table as old_rows for each statement execute function public.one_row_deletes();
drop trigger if exists one_row_delete on public.banned;
create trigger one_row_delete after delete on public.banned referencing old table as old_rows for each statement execute function public.one_row_deletes();
drop trigger if exists one_row_delete on public.leagues;
create trigger one_row_delete after delete on public.leagues referencing old table as old_rows for each statement execute function public.one_row_deletes();
drop trigger if exists one_row_delete on public.league_members;
create trigger one_row_delete after delete on public.league_members referencing old table as old_rows for each statement execute function public.one_row_deletes();
drop trigger if exists one_row_delete on public.admin_ips;
create trigger one_row_delete after delete on public.admin_ips referencing old table as old_rows for each statement execute function public.one_row_deletes();
create extension if not exists pg_net;
create table if not exists public.app_secrets (name text primary key, value text not null);
alter table public.app_secrets enable row level security;
insert into public.app_secrets (name, value) values ('alerts', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')) on conflict do nothing;
create or replace function public.send_alert(p_subject text, p_text text) returns void language plpgsql security definer set search_path = '' as $$ begin perform net.http_post(url := 'https://piyarjqbrukeammeonya.supabase.co/functions/v1/admin-alerts', body := jsonb_build_object('subject', p_subject, 'text', p_text), headers := jsonb_build_object('Content-Type', 'application/json', 'x-alert-secret', (select value from public.app_secrets where name = 'alerts'))); exception when others then null; end $$;
revoke execute on function public.send_alert(text, text) from public, anon, authenticated;
create table if not exists public.admin_log (id bigint generated always as identity primary key, created_at timestamptz not null default now(), email text, kind text not null, detail text, ips text[], session_id text);
alter table public.admin_log enable row level security;
drop policy if exists "admins read log" on public.admin_log;
create policy "admins read log" on public.admin_log for select to authenticated using ((select public.is_admin()));
grant select on public.admin_log to authenticated;
create or replace function public.admin_opened() returns json language plpgsql volatile security definer set search_path = '' as $$ declare em text := auth.jwt() ->> 'email'; sid text := coalesce(auth.jwt() ->> 'session_id', ''); ok boolean; k text; begin if em is null or not exists (select 1 from public.admins where lower(email) = lower(em)) then return json_build_object('admin', false); end if; ok := public.ip_allowed(); k := case when ok then 'admin opened' else 'blocked network' end; if not exists (select 1 from public.admin_log where session_id = sid and kind = k) then insert into public.admin_log (email, kind, ips, session_id) values (em, k, public.client_ips(), sid); perform public.send_alert('Football Legacy: ' || k, 'The admin page was ' || case when ok then 'opened' else 'requested from a network that is not approved' end || ' by ' || em || ' on ' || to_char(now() at time zone 'Asia/Nicosia', 'DD Mon YYYY HH24:MI') || ' (Cyprus time) from IP ' || coalesce(array_to_string(public.client_ips(), ', '), 'unknown') || '. If this was not you, change the footballlegacy.app Gmail password now.'); end if; return json_build_object('admin', true, 'ip_ok', ok); end $$;
revoke execute on function public.admin_opened() from public, anon;
grant execute on function public.admin_opened() to authenticated;
revoke execute on function public.admin_status() from public, anon, authenticated;
create or replace function public.report_alert() returns trigger language plpgsql security definer set search_path = '' as $$ declare n int; begin if new.page !~ '^#/[a-z0-9]' then return null; end if; select count(distinct coalesce(device, id::text)) into n from public.feedback where page = new.page and day is not distinct from new.day; if n = 5 then perform public.send_alert('Football Legacy: a puzzle was reported 5 times', 'Five players have reported ' || new.page || coalesce(' on matchday ' || new.day, '') || '. Latest message: ' || left(new.message, 400) || chr(10) || chr(10) || 'Open the admin page, Reports tab, to check it.'); end if; return null; end $$;
drop trigger if exists report_alert on public.feedback;
create trigger report_alert after insert on public.feedback for each row execute function public.report_alert();
create or replace function public.admin_rename_league(p_code text, p_name text) returns void language plpgsql security definer set search_path = '' as $$ begin if not public.is_admin() then raise exception 'not allowed'; end if; if not public.nick_ok(p_name) or char_length(trim(p_name)) not between 1 and 24 then raise exception 'bad name'; end if; update public.leagues set name = trim(p_name) where code = p_code; insert into public.admin_log (email, kind, detail, ips) values (auth.jwt() ->> 'email', 'rename league', p_code || ' to ' || trim(p_name), public.client_ips()); end $$;
create or replace function public.admin_delete_league(p_code text) returns void language plpgsql security definer set search_path = '' as $$ begin if not public.is_admin() then raise exception 'not allowed'; end if; delete from public.leagues where code = p_code; insert into public.admin_log (email, kind, detail, ips) values (auth.jwt() ->> 'email', 'delete league', p_code, public.client_ips()); end $$;
create or replace function public.admin_remove_member(p_id bigint) returns void language plpgsql security definer set search_path = '' as $$ declare who text; begin if not public.is_admin() then raise exception 'not allowed'; end if; delete from public.league_members where id = p_id returning code || ': ' || nick into who; insert into public.admin_log (email, kind, detail, ips) values (auth.jwt() ->> 'email', 'remove member', who, public.client_ips()); end $$;
revoke execute on function public.admin_rename_league(text, text) from public, anon;
revoke execute on function public.admin_delete_league(text) from public, anon;
revoke execute on function public.admin_remove_member(bigint) from public, anon;
grant execute on function public.admin_rename_league(text, text), public.admin_delete_league(text), public.admin_remove_member(bigint) to authenticated;

-- Reserved nicknames: guests play as "Guest 1234"; a chosen nickname belongs to one account.
create or replace function public.guest_name(d text) returns text language sql immutable set search_path = '' as $$ select 'Guest ' || (1000 + coalesce((select sum(ascii(substr(d, i, 1)) * i) from generate_series(1, length(d)) as i), 0) % 9000)::text $$;
create table if not exists public.nicknames (user_id uuid primary key references auth.users(id) on delete cascade, nick text not null check (char_length(nick) between 2 and 16), updated_at timestamptz not null default now());
create unique index if not exists nicknames_unique on public.nicknames (lower(nick));
alter table public.nicknames enable row level security;
drop policy if exists "read own nickname" on public.nicknames;
create policy "read own nickname" on public.nicknames for select to authenticated using (user_id = (select auth.uid()));
grant select on public.nicknames to authenticated;
create or replace function public.claim_nick(p_nick text) returns text language plpgsql security definer set search_path = '' as $$ declare u uuid := auth.uid(); v text := btrim(coalesce(p_nick, '')); begin if u is null then raise exception 'sign in first'; end if; if char_length(v) not between 2 and 16 or v !~ '^[[:alnum:] _.-]+$' or not public.nick_ok(v) or v ~* '^guest' or v ~* '(admin|moderator|football ?legacy|official)' then raise exception 'not allowed'; end if; if exists (select 1 from public.nicknames where lower(nick) = lower(v) and user_id <> u) then raise exception 'taken'; end if; insert into public.nicknames (user_id, nick) values (u, v) on conflict (user_id) do update set nick = excluded.nick, updated_at = now(); return v; exception when unique_violation then raise exception 'taken'; end $$;
revoke execute on function public.claim_nick(text) from public, anon;
grant execute on function public.claim_nick(text) to authenticated;
create or replace function public.set_identity() returns trigger language plpgsql security definer set search_path = '' as $$ declare u uuid := auth.uid(); begin if u is not null then new.device := u::text; new.nick := coalesce((select nick from public.nicknames where user_id = u), public.guest_name(u::text)); elsif new.device ~* '^[0-9a-f]{8}-[0-9a-f]{4}-' then raise exception 'sign in to play as this player'; else new.nick := public.guest_name(new.device); end if; return new; end $$;
drop trigger if exists aa_identity on public.scores;
create trigger aa_identity before insert on public.scores for each row execute function public.set_identity();
drop trigger if exists aa_identity on public.room_results;
create trigger aa_identity before insert on public.room_results for each row execute function public.set_identity();
drop trigger if exists aa_identity on public.room_live;
create trigger aa_identity before insert on public.room_live for each row execute function public.set_identity();
drop trigger if exists aa_identity on public.league_members;
create trigger aa_identity before insert on public.league_members for each row execute function public.set_identity();
drop trigger if exists aa_identity on public.feedback;
create trigger aa_identity before insert on public.feedback for each row execute function public.set_identity();
create or replace function public.set_host() returns trigger language plpgsql security definer set search_path = '' as $$ declare u uuid := auth.uid(); begin if u is not null then new.host := coalesce((select nick from public.nicknames where user_id = u), public.guest_name(u::text)); elsif new.host !~ '^Guest [0-9]{4}$' then new.host := 'Guest'; end if; return new; end $$;
drop trigger if exists aa_identity on public.rooms;
create trigger aa_identity before insert on public.rooms for each row execute function public.set_host();

-- Football Legacy 2.4: new games, server-checked scores, friend alerts, puzzle editor, weekly summary.
alter table public.scores drop constraint if exists scores_game_check;
alter table public.scores add constraint scores_game_check check (game in ('top10','lineup','hotcold','career','grid','whoami','higherlower','transfer','kits','draft','speed','weekly','legends','missing','timeline'));
alter table public.rooms drop constraint if exists rooms_game_check;
alter table public.rooms add constraint rooms_game_check check (game in ('top10','lineup','hotcold','career','grid','whoami','transfer','kits','draft','legends','missing','timeline'));
create or replace function public.beaten_since(p_key text, p_rooms text[], p_leagues text[], p_since timestamptz) returns table (kind text, code text, nick text, name text) language sql stable set search_path = '' as $$ with cur as (select ((now() at time zone 'utc')::date - date '2026-12-01' + 1) as d), mine as (select coalesce((select b.total from public.daily_board b, cur where b.device = p_key and b.day = cur.d), 0) as t) select 'room'::text, r.code, r.nick, null::text from public.room_results r join public.room_results me on me.code = r.code and me.device = p_key where r.code = any(p_rooms) and r.device <> p_key and r.created_at > p_since and r.pts > me.pts union all select 'league'::text, m.code, b.nick, l.name from public.league_members m join public.leagues l on l.code = m.code join public.daily_board b on b.device = m.device cross join cur cross join mine where m.code = any(p_leagues) and m.device <> p_key and b.day = cur.d and b.total > mine.t and exists (select 1 from public.league_members x where x.code = m.code and x.device = p_key) and exists (select 1 from public.scores s where s.device = m.device and s.day = cur.d and s.created_at > p_since) $$;
grant execute on function public.beaten_since(text, text[], text[], timestamptz) to anon, authenticated;
create or replace function public.check_score() returns trigger language plpgsql security definer set search_path = '' as $$ declare cur int := (now() at time zone 'utc')::date - date '2026-12-01' + 1; begin if public.is_banned(new.device) then raise exception 'blocked'; end if; if new.game = 'weekly' then if new.day < cur - 14 or new.day > cur + 1 then raise exception 'day out of range'; end if; elsif new.day < cur - 2 or new.day > cur + 1 then raise exception 'day out of range'; end if; if new.game in ('top10', 'legends') and (new.raw is null or new.raw not between 0 and 10 or new.pts <> new.raw * 10 or (new.won and new.raw <> 10)) then raise exception 'score does not add up'; end if; if new.game = 'grid' and (new.raw is null or new.raw not between 0 and 9 or new.pts <> new.raw * 11 + case when new.raw = 9 then 1 else 0 end or (new.won and new.raw < 6)) then raise exception 'score does not add up'; end if; if new.game = 'lineup' and not (new.pts = 100 or (new.pts % 9 = 0 and new.pts <= 90)) then raise exception 'score does not add up'; end if; if new.game = 'missing' and new.pts not in (0, 40, 70, 100) then raise exception 'score does not add up'; end if; if new.game = 'timeline' and new.pts not in (0, 10, 20, 30, 40, 70, 100) then raise exception 'score does not add up'; end if; if new.game in ('career', 'transfer') and new.pts not in (0, 10, 25, 40, 55, 70, 85, 100) then raise exception 'score does not add up'; end if; if new.game in ('whoami', 'weekly', 'speed') and new.pts % 10 <> 0 then raise exception 'score does not add up'; end if; if new.game = 'kits' and new.pts % 5 <> 0 then raise exception 'score does not add up'; end if; if (select count(*) from public.scores where device = new.device and created_at > now() - interval '1 minute') >= 15 then raise exception 'too many scores'; end if; if new.game in ('higherlower', 'speed') and (select count(*) from public.scores where device = new.device and game = new.game and day = new.day) >= 40 then raise exception 'daily limit reached'; end if; return new; end $$;
create table if not exists public.puzzle_overrides (game text not null, ref text not null, hidden_from int, patch jsonb, updated_at timestamptz not null default now(), primary key (game, ref));
alter table public.puzzle_overrides enable row level security;
drop policy if exists "read puzzle fixes" on public.puzzle_overrides;
drop policy if exists "admins manage puzzle fixes" on public.puzzle_overrides;
create policy "read puzzle fixes" on public.puzzle_overrides for select to anon, authenticated using (true);
create policy "admins manage puzzle fixes" on public.puzzle_overrides for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
grant select on public.puzzle_overrides to anon;
grant select, insert, update, delete on public.puzzle_overrides to authenticated;
drop trigger if exists one_row_delete on public.puzzle_overrides;
create trigger one_row_delete after delete on public.puzzle_overrides referencing old table as old_rows for each statement execute function public.one_row_deletes();
create or replace function public.weekly_summary() returns void language plpgsql security definer set search_path = '' as $$ declare cur int := (now() at time zone 'utc')::date - date '2026-12-01' + 1; players int; app int; finished int; newacc int; fb int; errs int; flagged int; top text; begin select count(distinct device), count(distinct device) filter (where platform = 'android'), count(*) filter (where kind = 'finish') into players, app, finished from public.events where day > cur - 7; select count(*) into newacc from auth.users where created_at > now() - interval '7 days'; select count(*) into fb from public.feedback where created_at > now() - interval '7 days'; select count(*) into errs from public.errors where created_at > now() - interval '7 days'; select count(*) into flagged from (select page, day from public.feedback where created_at > now() - interval '7 days' and page ~ '^#/[a-z0-9]' group by page, day having count(distinct coalesce(device, id::text)) >= 2) x; select string_agg(game || ': ' || n, ', ' order by n desc) into top from (select game, count(*) as n from public.events where kind = 'finish' and day > cur - 7 and game is not null group by game order by n desc limit 5) t; perform public.send_alert('Football Legacy: your week (matchday ' || cur || ')', 'Players this week: ' || players || ' (' || app || ' on the Android app)' || chr(10) || 'Puzzles finished: ' || finished || chr(10) || 'Most played: ' || coalesce(top, 'none yet') || chr(10) || 'New accounts: ' || newacc || chr(10) || 'Messages and reports: ' || fb || ' (' || flagged || ' puzzles reported by 2 or more players)' || chr(10) || 'App errors: ' || errs || chr(10) || chr(10) || 'Open the admin page for details: https://sooforce.github.io/football-games/#/admin'); end $$;
revoke execute on function public.weekly_summary() from public, anon, authenticated;
create extension if not exists pg_cron;
select cron.schedule('football-legacy-weekly-summary', '0 6 * * 1', 'select public.weekly_summary()');

-- One player, one row: scores made before signing in (on each device) move to the account.
create or replace view public.best_scores with (security_invoker = true) as select day, game, device, (array_agg(nick order by created_at desc))[1] as nick, max(pts) as best from public.scores where not public.is_banned(device) group by day, game, device;
create or replace view public.daily_board with (security_invoker = true) as select b.day, b.device, (select s.nick from public.scores s where s.device = b.device order by s.created_at desc limit 1) as nick, sum(b.best) as total, count(*) as games from public.best_scores b group by b.day, b.device;
create table if not exists public.device_links (device text primary key, user_id uuid not null references auth.users(id) on delete cascade, created_at timestamptz not null default now());
alter table public.device_links enable row level security;
create or replace function public.link_device(p_device text) returns int language plpgsql security definer set search_path = '' as $$ declare u uuid := auth.uid(); mine text; claimed text; moved int := 0; begin if u is null then raise exception 'sign in first'; end if; mine := u::text; if p_device is null or p_device = mine or p_device ~* '^[0-9a-f]{8}-[0-9a-f]{4}-' or char_length(p_device) not between 8 and 40 then return 0; end if; if exists (select 1 from public.device_links where device = p_device) then return 0; end if; select nick into claimed from public.nicknames where user_id = u; if exists (select 1 from public.scores where device = p_device and nick <> public.guest_name(p_device) and lower(nick) <> lower(coalesce(claimed, ''))) then raise exception 'these scores were played under a different nickname'; end if; insert into public.device_links (device, user_id) values (p_device, u); delete from public.scores s using public.scores a where s.device = p_device and a.device = mine and a.game = s.game and a.day = s.day and s.game not in ('higherlower', 'speed') and a.pts >= s.pts; delete from public.scores a using public.scores s where s.device = p_device and a.device = mine and a.game = s.game and a.day = s.day and a.game not in ('higherlower', 'speed'); update public.scores set device = mine, nick = coalesce(claimed, nick) where device = p_device; get diagnostics moved = row_count; delete from public.league_members m where m.device = p_device and exists (select 1 from public.league_members x where x.code = m.code and x.device = mine); update public.league_members set device = mine, nick = coalesce(claimed, nick) where device = p_device; delete from public.room_results r where r.device = p_device and exists (select 1 from public.room_results x where x.code = r.code and x.device = mine); update public.room_results set device = mine, nick = coalesce(claimed, nick) where device = p_device; return moved; end $$;
revoke execute on function public.link_device(text) from public, anon;
grant execute on function public.link_device(text) to authenticated;

-- Merging players (used by sign-in on each device and by the admin page).
create or replace function public.move_player(p_from text, p_to text, p_nick text) returns int language plpgsql security definer set search_path = '' as $$ declare moved int := 0; begin delete from public.scores s using public.scores a where s.device = p_from and a.device = p_to and a.game = s.game and a.day = s.day and s.game not in ('higherlower', 'speed') and a.pts >= s.pts; delete from public.scores a using public.scores s where s.device = p_from and a.device = p_to and a.game = s.game and a.day = s.day and a.game not in ('higherlower', 'speed'); update public.scores set device = p_to, nick = coalesce(p_nick, nick) where device = p_from; get diagnostics moved = row_count; delete from public.league_members m where m.device = p_from and exists (select 1 from public.league_members x where x.code = m.code and x.device = p_to); update public.league_members set device = p_to, nick = coalesce(p_nick, nick) where device = p_from; delete from public.room_results r where r.device = p_from and exists (select 1 from public.room_results x where x.code = r.code and x.device = p_to); update public.room_results set device = p_to, nick = coalesce(p_nick, nick) where device = p_from; return moved; end $$;
revoke execute on function public.move_player(text, text, text) from public, anon, authenticated;
create or replace function public.link_device(p_device text) returns int language plpgsql security definer set search_path = '' as $$ declare u uuid := auth.uid(); claimed text; begin if u is null then raise exception 'sign in first'; end if; if p_device is null or p_device = u::text or p_device ~* '^[0-9a-f]{8}-[0-9a-f]{4}-' or char_length(p_device) not between 8 and 40 then return 0; end if; if exists (select 1 from public.device_links where device = p_device) then return 0; end if; select nick into claimed from public.nicknames where user_id = u; if exists (select 1 from public.scores where device = p_device and nick <> public.guest_name(p_device) and lower(nick) <> lower(coalesce(claimed, ''))) then raise exception 'these scores were played under a different nickname'; end if; insert into public.device_links (device, user_id) values (p_device, u); return public.move_player(p_device, u::text, claimed); end $$;
create or replace function public.admin_merge_players(p_from text, p_to text) returns int language plpgsql security definer set search_path = '' as $$ declare n int; claimed text; begin if not public.is_admin() then raise exception 'not allowed'; end if; if p_from = p_to then return 0; end if; if p_to ~* '^[0-9a-f]{8}-[0-9a-f]{4}-' then select nick into claimed from public.nicknames where user_id = p_to::uuid; if p_from !~* '^[0-9a-f]{8}-[0-9a-f]{4}-' then insert into public.device_links (device, user_id) values (p_from, p_to::uuid) on conflict (device) do nothing; end if; end if; n := public.move_player(p_from, p_to, claimed); insert into public.admin_log (email, kind, detail, ips) values (auth.jwt() ->> 'email', 'merge players', p_from || ' into ' || p_to || ' (' || n || ' scores)', public.client_ips()); return n; end $$;
revoke execute on function public.admin_merge_players(text, text) from public, anon;
grant execute on function public.admin_merge_players(text, text) to authenticated;
create or replace function public.admin_merge_nick(p_nick text) returns int language plpgsql security definer set search_path = '' as $$ declare owner uuid; target text; d text; n int := 0; begin if not public.is_admin() then raise exception 'not allowed'; end if; select user_id into owner from public.nicknames where lower(nick) = lower(p_nick); if owner is not null then target := owner::text; else select device into target from public.scores where lower(nick) = lower(p_nick) order by created_at desc limit 1; end if; if target is null then return 0; end if; for d in select distinct device from public.scores where lower(nick) = lower(p_nick) and device <> target loop if d !~* '^[0-9a-f]{8}-[0-9a-f]{4}-' and owner is not null then insert into public.device_links (device, user_id) values (d, owner) on conflict (device) do nothing; end if; n := n + public.move_player(d, target, (select nick from public.nicknames where user_id = owner)); end loop; insert into public.admin_log (email, kind, detail, ips) values (auth.jwt() ->> 'email', 'merge nickname', p_nick || ' into ' || target || ' (' || n || ' scores)', public.client_ips()); return n; end $$;
revoke execute on function public.admin_merge_nick(text) from public, anon;
grant execute on function public.admin_merge_nick(text) to authenticated;

-- Spectrum (challenge between friends). The arrows stay secret in the database until a friend has answered.
create or replace function public.me_key(p_device text) returns text language plpgsql stable security definer set search_path = '' as $$ begin if auth.uid() is not null then return auth.uid()::text; end if; if p_device is null or p_device ~* '^[0-9a-f]{8}-[0-9a-f]{4}-' or char_length(p_device) not between 8 and 40 then raise exception 'bad player code'; end if; return p_device; end $$;
create or replace function public.me_nick(p_key text) returns text language sql stable security definer set search_path = '' as $$ select coalesce((select nick from public.nicknames where user_id::text = p_key), public.guest_name(p_key)) $$;
create table if not exists public.spectrum_games (code text primary key, device text not null, nick text not null, rounds jsonb not null, rematch_of text, created_at timestamptz not null default now());
alter table public.spectrum_games enable row level security;
create table if not exists public.spectrum_results (id bigint generated always as identity primary key, code text not null references public.spectrum_games(code) on delete cascade, device text not null, nick text not null, guesses int[] not null, scores int[] not null, total int not null, created_at timestamptz not null default now(), unique (code, device));
alter table public.spectrum_results enable row level security;
drop policy if exists "read spectrum results" on public.spectrum_results;
create policy "read spectrum results" on public.spectrum_results for select to anon, authenticated using (true);
grant select on public.spectrum_results to anon, authenticated;
create or replace function public.spectrum_create(p_device text, p_rounds jsonb, p_rematch_of text) returns text language plpgsql security definer set search_path = '' as $$ declare k text := public.me_key(p_device); c text; r jsonb; begin if public.is_banned(k) then raise exception 'blocked'; end if; if jsonb_typeof(p_rounds) <> 'array' or jsonb_array_length(p_rounds) <> 5 then raise exception 'need 5 rounds'; end if; for r in select * from jsonb_array_elements(p_rounds) loop if (r->>'cat')::int not between 0 and 19 or (r->>'target')::int not between 0 and 180 or (r->>'player')::int <= 0 then raise exception 'bad round'; end if; end loop; if (select count(*) from public.spectrum_games where device = k and created_at > now() - interval '1 hour') >= 20 then raise exception 'too many, try later'; end if; loop c := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6)); exit when not exists (select 1 from public.spectrum_games where code = c); end loop; insert into public.spectrum_games (code, device, nick, rounds, rematch_of) values (c, k, public.me_nick(k), (select jsonb_agg(jsonb_build_object('cat', (x->>'cat')::int, 'target', (x->>'target')::int, 'player', (x->>'player')::int) order by n) from jsonb_array_elements(p_rounds) with ordinality as e(x, n)), nullif(upper(p_rematch_of), '')); return c; end $$;
create or replace function public.spectrum_get(p_code text) returns json language sql stable security definer set search_path = '' as $$ select json_build_object('nick', g.nick, 'device', g.device, 'rounds', (select json_agg(json_build_object('cat', x->'cat', 'player', x->'player') order by n) from jsonb_array_elements(g.rounds) with ordinality as e(x, n))) from public.spectrum_games g where g.code = upper(p_code) $$;
create or replace function public.spectrum_submit(p_code text, p_device text, p_guesses int[]) returns json language plpgsql security definer set search_path = '' as $$ declare k text := public.me_key(p_device); g public.spectrum_games; t int[]; s int[] := '{}'; d int; i int; begin select * into g from public.spectrum_games where code = upper(p_code); if g.code is null then raise exception 'no such challenge'; end if; if g.device = k then raise exception 'you set this one'; end if; if public.is_banned(k) then raise exception 'blocked'; end if; if array_length(p_guesses, 1) <> 5 then raise exception 'need 5 answers'; end if; select array_agg((x->>'target')::int order by n) into t from jsonb_array_elements(g.rounds) with ordinality as e(x, n); for i in 1..5 loop if p_guesses[i] not between 0 and 180 then raise exception 'bad answer'; end if; d := abs(t[i] - p_guesses[i]); s := s || case when d <= 3 then 100 when d <= 8 then 60 when d <= 15 then 30 else 0 end; end loop; insert into public.spectrum_results (code, device, nick, guesses, scores, total) values (g.code, k, public.me_nick(k), p_guesses, s, (select sum(v) from unnest(s) v)); return json_build_object('targets', t, 'guesses', p_guesses, 'scores', s, 'total', (select sum(v) from unnest(s) v)); exception when unique_violation then raise exception 'already played'; end $$;
create or replace function public.spectrum_targets(p_code text, p_device text) returns int[] language sql stable security definer set search_path = '' as $$ select array_agg((x->>'target')::int order by n) from public.spectrum_games g, jsonb_array_elements(g.rounds) with ordinality as e(x, n) where g.code = upper(p_code) and (g.device = public.me_key(p_device) or exists (select 1 from public.spectrum_results r where r.code = g.code and r.device = public.me_key(p_device))) $$;
create or replace function public.spectrum_rematch(p_code text) returns json language sql stable security definer set search_path = '' as $$ select json_build_object('code', code, 'nick', nick) from public.spectrum_games where rematch_of = upper(p_code) order by created_at desc limit 1 $$;
grant execute on function public.spectrum_create(text, jsonb, text), public.spectrum_get(text), public.spectrum_submit(text, text, int[]), public.spectrum_targets(text, text), public.spectrum_rematch(text) to anon, authenticated;
revoke execute on function public.me_key(text), public.me_nick(text) from public, anon, authenticated;

-- Notifications: a private inbox per player. The Android app checks it in the background; the website shows it
-- when opened; players with an account who don't use the app also get an email (they can turn it off).
create table if not exists public.inbox_tokens (token text primary key, player text not null, app_seen timestamptz, created_at timestamptz not null default now());
alter table public.inbox_tokens enable row level security;
create table if not exists public.notifications (id bigint generated always as identity primary key, player text not null, title text not null, body text not null, link text, created_at timestamptz not null default now(), read_at timestamptz);
create index if not exists notifications_player on public.notifications (player, created_at desc);
alter table public.notifications enable row level security;
create table if not exists public.email_prefs (user_id uuid primary key references auth.users(id) on delete cascade, friends boolean not null default true);
alter table public.email_prefs enable row level security;
create or replace function public.send_mail(p_to text, p_subject text, p_text text) returns void language plpgsql security definer set search_path = '' as $$ begin perform net.http_post(url := 'https://piyarjqbrukeammeonya.supabase.co/functions/v1/admin-alerts', body := jsonb_build_object('to', p_to, 'subject', p_subject, 'text', p_text), headers := jsonb_build_object('Content-Type', 'application/json', 'x-alert-secret', (select value from public.app_secrets where name = 'alerts'))); exception when others then null; end $$;
revoke execute on function public.send_mail(text, text, text) from public, anon, authenticated;
create or replace function public.notify(p_player text, p_title text, p_body text, p_link text) returns void language plpgsql security definer set search_path = '' as $$ declare em text; begin insert into public.notifications (player, title, body, link) values (p_player, p_title, p_body, p_link); if p_player ~* '^[0-9a-f]{8}-[0-9a-f]{4}-' and not exists (select 1 from public.inbox_tokens where player = p_player and app_seen > now() - interval '3 days') and coalesce((select friends from public.email_prefs where user_id = p_player::uuid), true) then select email into em from auth.users where id = p_player::uuid; if em is not null then perform public.send_mail(em, 'Football Legacy: ' || p_title, p_body || chr(10) || chr(10) || 'Open it: https://sooforce.github.io/football-games/' || coalesce(p_link, '') || chr(10) || chr(10) || 'You get these emails because you have a Football Legacy account. Turn them off in Profile, Settings.'); end if; end if; exception when others then null; end $$;
revoke execute on function public.notify(text, text, text, text) from public, anon, authenticated;
create or replace function public.inbox_register(p_device text) returns text language plpgsql security definer set search_path = '' as $$ declare k text := public.me_key(p_device); t text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''); begin insert into public.inbox_tokens (token, player) values (t, k); return t; end $$;
create or replace function public.inbox_fetch(p_token text, p_since timestamptz, p_app boolean) returns json language plpgsql security definer set search_path = '' as $$ declare k text; begin select player into k from public.inbox_tokens where token = p_token; if k is null then return '[]'::json; end if; if p_app then update public.inbox_tokens set app_seen = now() where token = p_token; end if; return coalesce((select json_agg(json_build_object('id', id, 'title', title, 'body', body, 'link', link, 'at', created_at) order by created_at) from public.notifications where player = k and read_at is null and created_at > coalesce(p_since, now() - interval '14 days') and created_at > now() - interval '14 days'), '[]'::json); end $$;
create or replace function public.inbox_read(p_token text, p_ids bigint[]) returns void language sql security definer set search_path = '' as $$ update public.notifications n set read_at = now() from public.inbox_tokens t where t.token = p_token and n.player = t.player and n.id = any(p_ids) $$;
create or replace function public.set_email_prefs(p_friends boolean) returns void language sql security definer set search_path = '' as $$ insert into public.email_prefs (user_id, friends) values (auth.uid(), p_friends) on conflict (user_id) do update set friends = excluded.friends $$;
create or replace function public.get_email_prefs() returns boolean language sql stable security definer set search_path = '' as $$ select coalesce((select friends from public.email_prefs where user_id = auth.uid()), true) $$;
grant execute on function public.inbox_register(text), public.inbox_fetch(text, timestamptz, boolean), public.inbox_read(text, bigint[]) to anon, authenticated;
revoke execute on function public.set_email_prefs(boolean), public.get_email_prefs() from public, anon;
grant execute on function public.set_email_prefs(boolean), public.get_email_prefs() to authenticated;
create or replace function public.spectrum_notify() returns trigger language plpgsql security definer set search_path = '' as $$ declare g public.spectrum_games; begin if tg_table_name = 'spectrum_results' then select * into g from public.spectrum_games where code = new.code; perform public.notify(g.device, new.nick || ' took your Spectrum', new.nick || ' scored ' || new.total || ' out of 500 reading your arrows. See how close they got.', '#/spectrum/' || new.code); elsif new.rematch_of is not null then select * into g from public.spectrum_games where code = new.rematch_of; if g.code is not null and g.device <> new.device then perform public.notify(g.device, new.nick || ' set you a rematch', new.nick || ' answered your Spectrum and set five new arrows for you. Your turn.', '#/spectrum/' || new.code); end if; end if; return null; end $$;
drop trigger if exists spectrum_notify on public.spectrum_results;
create trigger spectrum_notify after insert on public.spectrum_results for each row execute function public.spectrum_notify();
drop trigger if exists spectrum_notify on public.spectrum_games;
create trigger spectrum_notify after insert on public.spectrum_games for each row execute function public.spectrum_notify();
create or replace function public.spectrum_send(p_code text, p_device text, p_nick text) returns boolean language plpgsql security definer set search_path = '' as $$ declare k text := public.me_key(p_device); g public.spectrum_games; u uuid; begin select * into g from public.spectrum_games where code = upper(p_code); if g.code is null or g.device <> k then raise exception 'not your challenge'; end if; select user_id into u from public.nicknames where lower(nick) = lower(btrim(p_nick)); if u is null then return false; end if; if (select count(*) from public.notifications where created_at > now() - interval '1 hour' and link = '#/spectrum/' || g.code) >= 10 then raise exception 'too many, try later'; end if; perform public.notify(u::text, g.nick || ' challenged you to Spectrum', g.nick || ' named five footballers for five secret arrows. Can you find them?', '#/spectrum/' || g.code); return true; end $$;
grant execute on function public.spectrum_send(text, text, text) to anon, authenticated;
