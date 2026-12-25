-- The owner approved five as the minimum question count before suspect identification.
update public.szpieg_rounds
set identification_min_questions = 5
where identification_min_questions < 5;

alter table public.szpieg_rounds
  alter column identification_min_questions set default 5,
  drop constraint if exists szpieg_rounds_identification_min_questions_check,
  add constraint szpieg_rounds_identification_min_questions_check
    check (identification_min_questions >= 5);
