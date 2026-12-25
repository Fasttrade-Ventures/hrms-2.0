-- LHDN employer number (E number) for the CP39 / e-Data PCB text file.
alter table public.branches
  add column if not exists lhdn_employer_number text;
