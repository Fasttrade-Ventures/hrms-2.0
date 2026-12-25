export function buildSuperContributionCsv(
  rows: Array<{
    employeeNumber: string;
    superFundName: string;
    superUsi: string;
    superMemberNumber: string;
    ordinaryTimeEarnings: number;
    superGuarantee: number;
    payDate?: string;
    contributionDueDate?: string;
  }>,
): string {
  const header =
    "employee_number,super_fund_name,super_usi,super_member_number,ordinary_time_earnings,super_guarantee,pay_date,contribution_due_date";
  const lines = rows.map((row) =>
    [
      row.employeeNumber,
      row.superFundName,
      row.superUsi,
      row.superMemberNumber,
      row.ordinaryTimeEarnings.toFixed(2),
      row.superGuarantee.toFixed(2),
      row.payDate ?? "",
      row.contributionDueDate ?? "",
    ]
      .map(escapeField)
      .join(","),
  );
  return [header, ...lines].join("\n");
}

function escapeField(value: string): string {
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}
