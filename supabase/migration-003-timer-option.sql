-- Timer on/off per quiz. Safe to run more than once.
alter table quizzes add column if not exists use_timer boolean not null default true;
