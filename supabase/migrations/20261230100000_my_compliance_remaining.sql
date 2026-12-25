-- Remaining Malaysian payroll compliance: payslip employer details, CP8D retirement
-- date, First Schedule flag, termination settlement, and PCB override reasons.
-- Additive only. Locked payrun amounts are not rewritten.

alter table public.organizations
  add column if not exists company_address text;

comment on column public.organizations.company_address is
  'Employer address printed on Malaysian payslips (Employment Act / Employment Regulations).';

alter table public.branches
  add column if not exists address text;

comment on column public.branches.address is
  'Branch address printed on payslips when set; otherwise the organisation address is used.';

alter table public.employees
  add column if not exists contract_end_date date,
  add column if not exists termination_kind text
    check (termination_kind is null or termination_kind in (
      'resignation', 'employer_termination', 'layoff', 'retirement', 'contract_end', 'misconduct'
    )),
  add column if not exists notice_mode text
    check (notice_mode is null or notice_mode in ('served', 'in_lieu', 'none')),
  add column if not exists unused_leave_days numeric(6,2),
  add column if not exists termination_include_benefit boolean not null default true;

comment on column public.employees.contract_end_date is
  'Contract end or contractual/statutory retirement date. CP8D field 6 uses this for staff over 60 instead of the 60th birthday.';
comment on column public.employees.termination_kind is
  'How employment ended. Employer termination and lay-off can attract Employment Act termination benefits.';
comment on column public.employees.notice_mode is
  'served = salary to last working day covers notice; in_lieu = payment in lieu of notice; none = no notice pay.';
comment on column public.employees.unused_leave_days is
  'Optional override of unused annual leave days paid on the final payrun. Null uses the remaining annual leave balance.';

alter table public.employee_profiles
  add column if not exists first_schedule_manual_worker boolean not null default false;

comment on column public.employee_profiles.first_schedule_manual_worker is
  'Employment Act First Schedule manual worker: OT and termination benefits apply even above RM4,000 a month.';

alter table public.employee_tax_profiles
  add column if not exists pcb_manual_reason text;

comment on column public.employee_tax_profiles.pcb_manual_reason is
  'Required reason when PCB is overridden with a manual amount.';

alter table public.payroll_payrun_items
  add column if not exists pcb_override_reason text;

comment on column public.payroll_payrun_items.pcb_override_reason is
  'Reason copied onto the payrun line when PCB is a manual override.';
