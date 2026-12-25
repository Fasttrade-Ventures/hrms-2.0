import { requireEmployeeContext } from "@/lib/employee/leave";
import { createClient } from "@/lib/supabase/server";

export type EmployeePayrollDeclarationsInput = {
  zakatAnnual: number;
  zakatMonthly: number;
  otherReliefs: number;
  voluntaryEpfExtraRate: number;
};

export type EmployeePayrollDeclarations = EmployeePayrollDeclarationsInput & {
  epfEmployeeRate: number;
};

function assertDeclarations(input: EmployeePayrollDeclarationsInput): EmployeePayrollDeclarationsInput {
  const fields: Array<[keyof EmployeePayrollDeclarationsInput, number, number]> = [
    ["zakatAnnual", 0, 1_000_000],
    ["zakatMonthly", 0, 100_000],
    ["otherReliefs", 0, 1_000_000],
    ["voluntaryEpfExtraRate", 0, 0.2],
  ];

  for (const [key, min, max] of fields) {
    const value = Number(input[key]);
    if (!Number.isFinite(value) || value < min || value > max) {
      throw new Error(`${key} must be between ${min} and ${max}.`);
    }
  }

  return {
    zakatAnnual: Number(input.zakatAnnual),
    zakatMonthly: Number(input.zakatMonthly),
    otherReliefs: Number(input.otherReliefs),
    voluntaryEpfExtraRate: Number(input.voluntaryEpfExtraRate),
  };
}

export async function getEmployeePayrollDeclarations(): Promise<EmployeePayrollDeclarations> {
  const { employeeId, organizationId } = await requireEmployeeContext();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("employees")
    .select(
      `employee_profiles(pay_basis, basic_salary, epf_employee_rate),
       employee_compensation(voluntary_epf_extra_rate, pay_basis, basic_salary),
       employee_tax_profiles(zakat_annual, zakat_monthly, tp1_payload)`,
    )
    .eq("organization_id", organizationId)
    .eq("id", employeeId)
    .maybeSingle();

  if (error) throw new Error(error.message);

  const compensation = Array.isArray(data?.employee_compensation)
    ? data?.employee_compensation[0]
    : data?.employee_compensation;
  const profile = Array.isArray(data?.employee_profiles)
    ? data?.employee_profiles[0]
    : data?.employee_profiles;
  const tax = Array.isArray(data?.employee_tax_profiles)
    ? data?.employee_tax_profiles[0]
    : data?.employee_tax_profiles;
  const tp1Payload = (tax?.tp1_payload ?? {}) as { otherReliefs?: number };

  return {
    zakatAnnual: Number(tax?.zakat_annual ?? 0),
    zakatMonthly: Number(tax?.zakat_monthly ?? 0),
    otherReliefs: Number(tp1Payload.otherReliefs ?? 0),
    voluntaryEpfExtraRate: Number(compensation?.voluntary_epf_extra_rate ?? 0),
    epfEmployeeRate: Number(profile?.epf_employee_rate ?? 11),
  };
}

export async function upsertEmployeePayrollDeclarations(
  input: EmployeePayrollDeclarationsInput,
): Promise<void> {
  const values = assertDeclarations(input);

  const { employeeId, organizationId } = await requireEmployeeContext();
  const supabase = await createClient();

  const { data: employee, error: fetchError } = await supabase
    .from("employees")
    .select(
      `employee_profiles(pay_basis, basic_salary),
       employee_compensation(pay_basis, basic_salary)`,
    )
    .eq("organization_id", organizationId)
    .eq("id", employeeId)
    .maybeSingle();

  if (fetchError) throw new Error(fetchError.message);

  const compensation = Array.isArray(employee?.employee_compensation)
    ? employee?.employee_compensation[0]
    : employee?.employee_compensation;
  const profile = Array.isArray(employee?.employee_profiles)
    ? employee?.employee_profiles[0]
    : employee?.employee_profiles;

  const { data: existingTax } = await supabase
    .from("employee_tax_profiles")
    .select("tp1_payload")
    .eq("employee_id", employeeId)
    .eq("organization_id", organizationId)
    .maybeSingle();
  const existingClaims = (existingTax?.tp1_payload ?? {}) as Record<string, number>;

  const { error: taxError } = await supabase.from("employee_tax_profiles").upsert({
    employee_id: employeeId,
    organization_id: organizationId,
    zakat_annual: values.zakatAnnual,
    zakat_monthly: values.zakatMonthly,
    tp1_payload: { ...existingClaims, otherReliefs: values.otherReliefs },
    updated_at: new Date().toISOString(),
  });

  if (taxError) throw new Error(taxError.message);

  const payBasis = (compensation?.pay_basis ?? profile?.pay_basis ?? "monthly") as
    | "monthly"
    | "hourly"
    | "daily";
  const basicSalary = Number(compensation?.basic_salary ?? profile?.basic_salary ?? 0);

  const { error: compError } = await supabase.from("employee_compensation").upsert({
    employee_id: employeeId,
    organization_id: organizationId,
    pay_basis: payBasis,
    basic_salary: basicSalary,
    voluntary_epf_extra_rate: values.voluntaryEpfExtraRate,
    updated_at: new Date().toISOString(),
  });

  if (compError) throw new Error(compError.message);
}
