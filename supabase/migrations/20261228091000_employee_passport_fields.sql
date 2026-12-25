-- Passport details for non-MyKad employees: LHDN CP39 (fields 15-16) and EA form.
alter table public.employee_profiles
  add column if not exists passport_number text,
  add column if not exists passport_country text
    check (passport_country is null or passport_country ~ '^[A-Z]{2}$');
