-- Claims are paid as reimbursements unless a claim type is explicitly marked taxable.
alter table public.claim_types
  alter column payroll_treatment set default 'reimbursement';

update public.claim_types
set payroll_treatment = 'reimbursement'
where payroll_treatment = 'taxable';
