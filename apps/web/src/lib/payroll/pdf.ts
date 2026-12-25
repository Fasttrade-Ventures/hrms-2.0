export type PayslipLine = {
  label: string;
  amount: number;
};

function pdfText(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function formatPayDate(value?: string | null): string {
  if (value && /^\d{4}-\d{2}-\d{2}/.test(value)) {
    const [year, month, day] = value.slice(0, 10).split("-");
    return `${day}/${month}/${year}`;
  }
  const now = new Date();
  return `${String(now.getDate()).padStart(2, "0")}/${String(now.getMonth() + 1).padStart(2, "0")}/${now.getFullYear()}`;
}

export function generatePayslipPdf(data: {
  companyName?: string;
  companyAddress?: string | null;
  abn?: string | null;
  superFundName?: string | null;
  payDate?: string | null;
  wagePeriodStart?: string | null;
  wagePeriodEnd?: string | null;
  employerEpfNumber?: string | null;
  employerSocsoCode?: string | null;
  employerLhdnNumber?: string | null;
  employerHrdfNumber?: string | null;
  employeeName: string;
  employeeNumber: string;
  periodLabel: string;
  grossPay: number;
  netPay: number;
  epfEmployee: number;
  epfEmployer: number;
  socsoEmployee: number;
  socsoEmployer: number;
  eisEmployee: number;
  eisEmployer: number;
  pcb: number;
  /** Omitted means Malaysia. Australian payslips show PAYG and super, not EPF, SOCSO, EIS or PCB. */
  country?: "MY" | "AU";
  paygWithholding?: number;
  superGuarantee?: number;
  /** Itemised earnings (Employment Regulations 1957 Reg. 9). Falls back to Gross Pay when omitted. */
  earnings?: PayslipLine[];
  /** Itemised non-statutory deductions (e.g. unpaid leave, advances). */
  deductions?: PayslipLine[];
}): Uint8Array {
  let stream = "";
  const isAu = data.country === "AU";
  const amount = (value: number) => `${isAu ? "A$" : "RM "}${value.toFixed(2)}`;
  const companyName = (data.companyName?.trim() || "Hirix HR").toUpperCase();

  // 1. Draw Green Header Bar
  stream += "0.11 0.23 0.16 rg\n"; // Deep forest green fill (#1b3a28)
  stream += "0 760 595 82 re f\n"; // Green bar at the top

  // 2. Header Text (White)
  stream += `BT\n/F2 16 Tf\n1.0 1.0 1.0 rg\n50 800 Td (${pdfText(companyName)}) Tj\nET\n`;
  stream += `BT\n/F1 9 Tf\n1.0 1.0 1.0 rg\n50 780 Td (${pdfText(
    isAu && data.abn ? `ABN ${data.abn}` : "Employee Salary Statement - Locked Payroll",
  )}) Tj\nET\n`;
  stream += "BT\n/F2 12 Tf\n1.0 1.0 1.0 rg\n420 790 Td (PAYSLIP) Tj\nET\n";
  stream += `BT\n/F1 10 Tf\n1.0 1.0 1.0 rg\n420 775 Td (${pdfText(data.periodLabel)}) Tj\nET\n`;
  if (data.companyAddress?.trim()) {
    stream += `BT\n/F1 8 Tf\n1.0 1.0 1.0 rg\n50 768 Td (${pdfText(data.companyAddress.trim().slice(0, 70))}) Tj\nET\n`;
  }

  // 3. Section 1: Employee Information
  stream += "0.89 0.93 0.90 rg\n"; // Soft mint/sage background (#e4ede6)
  stream += "50 710 495 20 re f\n"; // Mint banner
  stream += "BT\n/F2 9 Tf\n0.11 0.23 0.16 rg\n60 716 Td (EMPLOYEE DETAILS) Tj\nET\n"; // Forest green text

  // Details text
  stream += `BT\n/F2 9 Tf\n0.29 0.42 0.32 rg\n50 685 Td (Employee Name:) Tj\nET\nBT\n/F1 9 Tf\n0.11 0.23 0.16 rg\n150 685 Td (${pdfText(data.employeeName)}) Tj\nET\n`;
  stream += `BT\n/F2 9 Tf\n0.29 0.42 0.32 rg\n50 665 Td (Employee ID:) Tj\nET\nBT\n/F1 9 Tf\n0.11 0.23 0.16 rg\n150 665 Td (${pdfText(data.employeeNumber)}) Tj\nET\n`;
  const paymentDateStr = formatPayDate(data.payDate);
  stream += `BT\n/F2 9 Tf\n0.29 0.42 0.32 rg\n320 665 Td (Payment Date:) Tj\nET\nBT\n/F1 9 Tf\n0.11 0.23 0.16 rg\n430 665 Td (${paymentDateStr}) Tj\nET\n`;
  const periodStart = data.wagePeriodStart ? formatPayDate(data.wagePeriodStart) : "";
  const periodEnd = data.wagePeriodEnd ? formatPayDate(data.wagePeriodEnd) : "";
  if (periodStart && periodEnd) {
    stream += `BT\n/F2 9 Tf\n0.29 0.42 0.32 rg\n50 645 Td (Wage period:) Tj\nET\nBT\n/F1 9 Tf\n0.11 0.23 0.16 rg\n150 645 Td (${pdfText(`${periodStart} - ${periodEnd}`)}) Tj\nET\n`;
  }
  if (!isAu) {
    const numbers = [
      data.employerEpfNumber ? `EPF ${data.employerEpfNumber}` : "",
      data.employerSocsoCode ? `SOCSO ${data.employerSocsoCode}` : "",
      data.employerLhdnNumber ? `LHDN ${data.employerLhdnNumber}` : "",
      data.employerHrdfNumber ? `HRD Corp ${data.employerHrdfNumber}` : "",
    ]
      .filter(Boolean)
      .join("   ");
    if (numbers) {
      stream += `BT\n/F1 8 Tf\n0.29 0.42 0.32 rg\n50 630 Td (${pdfText(numbers.slice(0, 95))}) Tj\nET\n`;
    }
  }

  // Horizontal divider (Warm Sand border: #d5d0c4)
  stream += "0.84 0.82 0.77 RG\n0.5 w\n50 618 m 545 618 l S\n";

  // 4. Section 2: Earnings & Deductions
  stream += "0.89 0.93 0.90 rg\n"; // Soft mint/sage background (#e4ede6)
  stream += "50 590 495 20 re f\n";
  stream += "BT\n/F2 9 Tf\n0.11 0.23 0.16 rg\n60 596 Td (SALARY & DEDUCTIONS SUMMARY) Tj\nET\n";

  // Table Columns headers
  stream += "BT\n/F2 9 Tf\n0.11 0.23 0.16 rg\n50 560 Td (Earnings) Tj\nET\nBT\n/F2 9 Tf\n0.11 0.23 0.16 rg\n230 560 Td (Employee Deductions) Tj\nET\nBT\n/F2 9 Tf\n0.11 0.23 0.16 rg\n410 560 Td (Employer Contributions) Tj\nET\n";
  stream += "0.84 0.82 0.77 RG\n0.5 w\n50 552 m 545 552 l S\n"; // Line under headers

  // Table rows
  stream += "0.11 0.23 0.16 rg\n";
  const earningLines =
    data.earnings && data.earnings.length > 0
      ? data.earnings
      : [{ label: "Basic Salary", amount: data.grossPay }];

  let earningY = 532;
  for (const line of earningLines) {
    stream += `BT\n/F1 9 Tf\n50 ${earningY} Td (${pdfText(line.label.slice(0, 22))}) Tj\nET\nBT\n/F1 9 Tf\n140 ${earningY} Td (${amount(line.amount)}) Tj\nET\n`;
    earningY -= 16;
  }

  let deductionY = 532;
  if (isAu) {
    const payg = data.paygWithholding ?? 0;
    const superAmount = data.superGuarantee ?? 0;
    stream += `BT\n/F1 9 Tf\n230 ${deductionY} Td (PAYG) Tj\nET\nBT\n/F1 9 Tf\n320 ${deductionY} Td (${amount(payg)}) Tj\nET\n`;
    deductionY -= 16;
    const fund = data.superFundName?.trim();
    stream += `BT\n/F1 9 Tf\n410 532 Td (${pdfText(fund ? `Super ${fund}`.slice(0, 28) : "Super (employer)")}) Tj\nET\nBT\n/F1 9 Tf\n410 518 Td (${amount(superAmount)}) Tj\nET\n`;
  } else {
    stream += `BT\n/F1 9 Tf\n230 532 Td (EPF) Tj\nET\nBT\n/F1 9 Tf\n320 532 Td (${amount(data.epfEmployee)}) Tj\nET\n`;
    stream += `BT\n/F1 9 Tf\n410 532 Td (EPF) Tj\nET\nBT\n/F1 9 Tf\n500 532 Td (${amount(data.epfEmployer)}) Tj\nET\n`;

    stream += `BT\n/F1 9 Tf\n230 514 Td (SOCSO) Tj\nET\nBT\n/F1 9 Tf\n320 514 Td (${amount(data.socsoEmployee)}) Tj\nET\n`;
    stream += `BT\n/F1 9 Tf\n410 514 Td (SOCSO) Tj\nET\nBT\n/F1 9 Tf\n500 514 Td (${amount(data.socsoEmployer)}) Tj\nET\n`;

    stream += `BT\n/F1 9 Tf\n230 496 Td (EIS) Tj\nET\nBT\n/F1 9 Tf\n320 496 Td (${amount(data.eisEmployee)}) Tj\nET\n`;
    stream += `BT\n/F1 9 Tf\n410 496 Td (EIS) Tj\nET\nBT\n/F1 9 Tf\n500 496 Td (${amount(data.eisEmployer)}) Tj\nET\n`;

    stream += `BT\n/F1 9 Tf\n230 478 Td (PCB (Tax)) Tj\nET\nBT\n/F1 9 Tf\n320 478 Td (${amount(data.pcb)}) Tj\nET\n`;
    deductionY = 462;
  }

  let extraDeductionsTotal = 0;
  for (const line of data.deductions ?? []) {
    const val = Math.abs(line.amount);
    extraDeductionsTotal += val;
    stream += `BT\n/F1 9 Tf\n230 ${deductionY} Td (${pdfText(line.label.slice(0, 22))}) Tj\nET\nBT\n/F1 9 Tf\n320 ${deductionY} Td (${amount(val)}) Tj\nET\n`;
    deductionY -= 16;
  }

  const lowestY = Math.min(earningY, deductionY, 462);
  const dividerY = Math.max(240, lowestY - 6);
  const totalsY = dividerY - 25;
  const netBoxY = totalsY - 60;
  const footerY = netBoxY - 65;

  // Draw another divider
  stream += `0.84 0.82 0.77 RG\n0.5 w\n50 ${dividerY} m 545 ${dividerY} l S\n`;

  // Totals
  stream += `BT\n/F2 9 Tf\n0.11 0.23 0.16 rg\n50 ${totalsY} Td (Gross Pay:) Tj\nET\nBT\n/F2 9 Tf\n0.11 0.23 0.16 rg\n140 ${totalsY} Td (${amount(data.grossPay)}) Tj\nET\n`;

  const totalDeductions =
    (isAu
      ? (data.paygWithholding ?? 0)
      : data.epfEmployee + data.socsoEmployee + data.eisEmployee + data.pcb) + extraDeductionsTotal;
  stream += `BT\n/F2 9 Tf\n0.11 0.23 0.16 rg\n230 ${totalsY} Td (Total Deductions:) Tj\nET\nBT\n/F2 9 Tf\n0.11 0.23 0.16 rg\n320 ${totalsY} Td (${amount(totalDeductions)}) Tj\nET\n`;

  // Draw Net Pay highlight box
  stream += "0.11 0.23 0.16 rg\n"; // Deep forest green background
  stream += `50 ${netBoxY} 495 36 re f\n`; // Solid green block
  stream += `BT\n/F2 11 Tf\n1.0 1.0 1.0 rg\n70 ${netBoxY + 14} Td (NET PAY RECEIVED:) Tj\nET\n`;
  stream += `BT\n/F2 11 Tf\n1.0 1.0 1.0 rg\n250 ${netBoxY + 14} Td (${amount(data.netPay)}) Tj\nET\n`;

  // Footer note
  stream += `BT\n/F1 8 Tf\n0.48 0.56 0.49 rg\n50 ${footerY} Td (* This is a computer-generated document and does not require a physical signature.) Tj\nET\n`;
  stream += `BT\n/F1 8 Tf\n0.48 0.56 0.49 rg\n50 ${footerY - 12} Td (Generated securely via Hirix HR.) Tj\nET\n`;

  const catalog = `1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`;
  const pages = `2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n`;
  const page = `3 0 obj\n<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> /F2 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >> >> >> /MediaBox [0 0 595 842] /Contents 4 0 R >>\nendobj\n`;
  
  const streamLength = stream.length;
  const content = `4 0 obj\n<< /Length ${streamLength} >>\nstream\n${stream}endstream\nendobj\n`;

  const header = `%PDF-1.4\n`;
  const offset1 = header.length;
  const offset2 = offset1 + catalog.length;
  const offset3 = offset2 + pages.length;
  const offset4 = offset3 + page.length;
  const xrefOffset = offset4 + content.length;

  const xref = `xref\n0 5\n0000000000 65535 f \n${String(offset1).padStart(10, "0")} 00000 n \n${String(offset2).padStart(10, "0")} 00000 n \n${String(offset3).padStart(10, "0")} 00000 n \n${String(offset4).padStart(10, "0")} 00000 n \n`;
  
  const trailer = `trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  const pdfStr = header + catalog + pages + page + content + xref + trailer;
  
  const buf = new Uint8Array(pdfStr.length);
  for (let i = 0; i < pdfStr.length; i++) {
    buf[i] = pdfStr.charCodeAt(i);
  }
  return buf;
}
