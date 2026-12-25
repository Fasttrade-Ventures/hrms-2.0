alter table public.employee_profiles
  add column if not exists payg_scale text not null default 'standard';

alter table public.employee_profiles
  drop constraint if exists employee_profiles_payg_scale_check;

alter table public.employee_profiles
  add constraint employee_profiles_payg_scale_check check (
    payg_scale in (
      'standard',
      'foreign_resident',
      'full_medicare_exemption',
      'half_medicare_exemption',
      'no_tfn_resident',
      'no_tfn_foreign_resident'
    )
  );
