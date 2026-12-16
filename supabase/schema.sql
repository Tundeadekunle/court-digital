-- ============================================================================
-- THE DOCKET — Digital Court Supabase Schema
-- Run this in your Supabase SQL Editor to enable persistent cloud cases,
-- live jury votes, precedents, and Realtime courtroom state sync.
-- ============================================================================

create table if not exists public.court_cases (
  id text primary key,
  category text not null,
  court_name text not null,
  status text not null default 'LIVE NOW',
  mode text not null default 'Live Holo-Court',
  title text not null,
  plaintiff_handle text not null,
  defense_handle text not null,
  judge_name text not null default 'Hon. Justice Vance',
  guilty_pct integer not null default 50,
  gallery_count integer not null default 1,
  upvotes integer not null default 1,
  proposed_sentence text not null,
  payload jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists public.court_precedents (
  id text primary key,
  category text not null,
  court_name text not null,
  title text not null,
  summary text not null,
  ruling text not null,
  pct integer not null,
  citations integer not null default 1,
  sentence text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.court_votes (
  id uuid primary key default gen_random_uuid(),
  case_id text not null references public.court_cases(id) on delete cascade,
  participant_id text not null,
  seat_number integer,
  vote text not null check (vote in ('guilty', 'not_guilty', 'split')),
  created_at timestamptz not null default now(),
  unique (case_id, participant_id)
);

-- Enable Row Level Security (public entertainment rooms; tighten with auth.uid() when adding accounts)
alter table public.court_cases enable row level security;
alter table public.court_precedents enable row level security;
alter table public.court_votes enable row level security;

create policy "Public read cases" on public.court_cases for select using (true);
create policy "Public insert cases" on public.court_cases for insert with check (true);
create policy "Public update cases" on public.court_cases for update using (true);

create policy "Public read precedents" on public.court_precedents for select using (true);
create policy "Public insert precedents" on public.court_precedents for insert with check (true);
create policy "Public update precedents" on public.court_precedents for update using (true);

create policy "Public read votes" on public.court_votes for select using (true);
create policy "Public upsert votes" on public.court_votes for insert with check (true);
create policy "Public update votes" on public.court_votes for update using (true);

-- Enable Supabase Realtime publications for live table updates
alter publication supabase_realtime add table public.court_cases;
alter publication supabase_realtime add table public.court_precedents;
alter publication supabase_realtime add table public.court_votes;
