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
