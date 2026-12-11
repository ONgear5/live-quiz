-- All question types: number/slider answers in `value`, typed answers in `text`. Safe to run more than once.
alter table answers alter column choice drop not null;
alter table answers add column if not exists value numeric;
alter table answers add column if not exists text text;
