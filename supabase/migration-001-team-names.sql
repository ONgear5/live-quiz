-- Only for databases created before team_names existed. Safe to run more than once.
alter table quizzes add column if not exists team_names text[] not null default '{}';
