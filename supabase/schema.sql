-- Run once in Supabase: Dashboard → SQL Editor → paste → Run.

create extension if not exists pgcrypto;

create table quizzes (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  instructions text not null default '',
  -- [{ "text": "...", "options": ["A","B","C","D"], "correct": [0], "time": 30, "image": "/charts/x.svg" }]
  questions jsonb not null default '[]',
  team_names text[] not null default '{}',   -- optional pre-registered teams for the join list
  use_timer boolean not null default true,   -- false: questions stay open until the host ends them
  created_at timestamptz not null default now()
);

create table games (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references quizzes(id) on delete cascade,
  code text not null unique,
  phase text not null default 'lobby' check (phase in ('lobby', 'question', 'reveal', 'ended')),
  q_idx int not null default -1,
  q_started_at timestamptz,
  created_at timestamptz not null default now()
);

create table teams (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references games(id) on delete cascade,
  name text not null,
  email text not null,
  created_at timestamptz not null default now()
);
create unique index teams_name_per_game on teams (game_id, lower(name));

create table answers (
  team_id uuid not null references teams(id) on delete cascade,
  game_id uuid not null references games(id) on delete cascade,
  q_idx int not null,
  choice int[],                   -- option indexes / order / pairs / tap point, per question type
  value numeric,                  -- number and slider answers
  text text,                      -- typed, word cloud and open-ended answers
  points int not null,
  ms int not null,
  primary key (team_id, q_idx)   -- one answer per team per question
);
create index answers_game_q on answers (game_id, q_idx);

-- Lock everything down. The Next.js server uses the service-role key (bypasses RLS);
-- browsers only get to READ the games row (code/phase/question number/start time, no answers),
-- which is what Realtime needs to push "next question" to every phone.
alter table quizzes enable row level security;
alter table games   enable row level security;
alter table teams   enable row level security;
alter table answers enable row level security;

create policy "anyone can read game state" on games for select using (true);

alter publication supabase_realtime add table games;
