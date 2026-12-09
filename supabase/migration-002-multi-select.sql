-- Multi-select answers: store the chosen option indexes as an array. Safe to run once.
alter table answers alter column choice type int[] using array[choice];
