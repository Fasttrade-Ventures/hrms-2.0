-- Unpaid leave reduces the wage each scheme is charged on (EPF, SOCSO, EIS, PCB, HRD levy), so the
-- seeded deduction carries every statutory flag. Earlier payruns are not recalculated.
update public.payroll_components
set is_epf = true, is_socso = true, is_eis = true, is_pcb = true, is_hrdf = true
where is_system and code = 'DED_UNPAID_LEAVE';
