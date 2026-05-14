-- Spelling Quest — Supabase schema
-- Run this in your Supabase SQL editor (Dashboard → SQL Editor → New query)

-- ── PROFILES ──────────────────────────────────────────────────────────────────
create table if not exists profiles (
  id         uuid primary key default gen_random_uuid(),
  parent_id  uuid references auth.users(id) on delete cascade not null,
  slot       text not null check (slot in ('child1', 'child2')),
  name       text not null default '',
  coins      integer not null default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique (parent_id, slot)
);

-- ── WORD BANKS ────────────────────────────────────────────────────────────────
create table if not exists word_banks (
  id         uuid primary key default gen_random_uuid(),
  profile_id uuid references profiles(id) on delete cascade not null,
  week       text not null,
  words      text[] not null default '{}',
  created_at timestamptz default now()
);

-- ── COIN TRANSACTIONS ─────────────────────────────────────────────────────────
create table if not exists coin_transactions (
  id         uuid primary key default gen_random_uuid(),
  profile_id uuid references profiles(id) on delete cascade not null,
  amount     integer not null,
  reason     text not null default '',
  created_at timestamptz default now()
);

-- ── TEST SESSIONS ─────────────────────────────────────────────────────────────
create table if not exists test_sessions (
  id                 uuid primary key default gen_random_uuid(),
  profile_id         uuid references profiles(id) on delete cascade not null,
  total_coins_earned integer not null default 0,
  is_perfect_score   boolean not null default false,
  words_tested       integer not null default 0,
  completed_at       timestamptz default now()
);

-- ── TEST RESULTS (per-word) ───────────────────────────────────────────────────
create table if not exists test_results (
  id          uuid primary key default gen_random_uuid(),
  session_id  uuid references test_sessions(id) on delete cascade not null,
  profile_id  uuid references profiles(id) on delete cascade not null,
  word        text not null,
  correct     boolean not null default false,
  attempts    integer not null default 0,
  coins_earned integer not null default 0
);

-- ── ROW LEVEL SECURITY ────────────────────────────────────────────────────────
alter table profiles         enable row level security;
alter table word_banks       enable row level security;
alter table coin_transactions enable row level security;
alter table test_sessions    enable row level security;
alter table test_results     enable row level security;

create policy "owner" on profiles
  for all using (auth.uid() = parent_id);

create policy "owner" on word_banks
  for all using (
    profile_id in (select id from profiles where parent_id = auth.uid())
  );

create policy "owner" on coin_transactions
  for all using (
    profile_id in (select id from profiles where parent_id = auth.uid())
  );

create policy "owner" on test_sessions
  for all using (
    profile_id in (select id from profiles where parent_id = auth.uid())
  );

create policy "owner" on test_results
  for all using (
    session_id in (
      select ts.id from test_sessions ts
      join profiles p on p.id = ts.profile_id
      where p.parent_id = auth.uid()
    )
  );

-- ── UPDATED_AT TRIGGER (optional) ────────────────────────────────────────────
create or replace function touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end;
$$;

create trigger profiles_updated_at
  before update on profiles
  for each row execute procedure touch_updated_at();
