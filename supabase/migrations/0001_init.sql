-- Football Killer — accounts + cloud stats (run in Supabase SQL editor).
-- Auth is Supabase Google sign-in; these tables hang off auth.users.

-- ── profiles ────────────────────────────────────────────────────────────────
create table if not exists public.profiles (
  id          uuid primary key references auth.users on delete cascade,
  display_name text,
  -- pack unlocks + Road To Glory progression (filled in later phases)
  unlocks     jsonb not null default '{}'::jsonb,   -- e.g. { "championsleague": true }
  rtg_stage   text,
  rtg_career_wins int not null default 0,
  created_at  timestamptz not null default now()
);

-- ── per-user stats (1:1) ─────────────────────────────────────────────────────
create table if not exists public.user_stats (
  user_id           uuid primary key references auth.users on delete cascade,
  -- overall (all modes)
  matches_played    int not null default 0,
  wins              int not null default 0,
  questions_answered int not null default 0,
  questions_correct int not null default 0,
  fastest_answer_ms int,                       -- min; null until first answer
  killer_survived   int not null default 0,
  finish_sum        int not null default 0,    -- sum of finishing positions (for avg finish)
  finish_count      int not null default 0,
  -- Challenge Mates
  challenge_matches int not null default 0,
  challenge_wins    int not null default 0,
  challenge_furthest_round int not null default 0,
  -- Beat The Streak (per-pack best round) + Road To Glory added in later phases
  streak_best       jsonb not null default '{}'::jsonb,  -- { "prem": 12, ... }
  updated_at        timestamptz not null default now()
);

-- ── RLS: a user can only see/edit their own rows ──────────────────────────────
alter table public.profiles   enable row level security;
alter table public.user_stats enable row level security;

drop policy if exists "own profile read"  on public.profiles;
drop policy if exists "own profile write" on public.profiles;
create policy "own profile read"  on public.profiles for select using (auth.uid() = id);
create policy "own profile write" on public.profiles for all using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "own stats read"  on public.user_stats;
drop policy if exists "own stats write" on public.user_stats;
create policy "own stats read"  on public.user_stats for select using (auth.uid() = user_id);
create policy "own stats write" on public.user_stats for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ── auto-create profile + stats row on signup ─────────────────────────────────
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
    values (new.id, coalesce(new.raw_user_meta_data->>'name', new.raw_user_meta_data->>'full_name'))
    on conflict (id) do nothing;
  insert into public.user_stats (user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
end; $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ── atomic stat increment (read-modify-write done server-side) ────────────────
-- Pass deltas; mins (fastest) handled specially. Used by the app on match end.
create or replace function public.bump_stats(
  d_matches int, d_wins int, d_qa int, d_qc int, d_killer int,
  d_finish_sum int, d_finish_count int,
  d_ch_matches int, d_ch_wins int, ch_round int, fastest int
) returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.user_stats (user_id) values (auth.uid()) on conflict (user_id) do nothing;
  update public.user_stats set
    matches_played = matches_played + d_matches,
    wins = wins + d_wins,
    questions_answered = questions_answered + d_qa,
    questions_correct = questions_correct + d_qc,
    killer_survived = killer_survived + d_killer,
    finish_sum = finish_sum + d_finish_sum,
    finish_count = finish_count + d_finish_count,
    challenge_matches = challenge_matches + d_ch_matches,
    challenge_wins = challenge_wins + d_ch_wins,
    challenge_furthest_round = greatest(challenge_furthest_round, coalesce(ch_round, 0)),
    fastest_answer_ms = case
      when fastest is null then fastest_answer_ms
      when fastest_answer_ms is null then fastest
      else least(fastest_answer_ms, fastest) end,
    updated_at = now()
  where user_id = auth.uid();
end; $$;
