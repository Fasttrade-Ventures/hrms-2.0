export function buildDocumentComplianceEmail(input: {
  recipientName: string;
  employeeName: string;
  documentType: string;
  status: string;
  expiresAt?: string | null;
  audience: "employee" | "hr";
  remainingDays?: number | null;
}) {
  const statusLabel =
    input.status === "expiring"
      ? "expiring soon"
      : input.status === "expired"
        ? "expired"
        : "missing";

  let displayLabel = statusLabel;
  if (input.status === "expiring" && input.remainingDays !== undefined && input.remainingDays !== null) {
    displayLabel = `expires in ${input.remainingDays} days`;
  }

  const subject =
    input.status === "expiring" && input.remainingDays !== undefined && input.remainingDays !== null
      ? (input.audience === "hr"
          ? `${input.employeeName} — ${input.documentType} ${displayLabel}`
          : `Action needed: Your ${input.documentType.toLowerCase()} ${displayLabel}`)
      : (input.audience === "hr"
          ? `${input.employeeName} — ${input.documentType} is ${statusLabel}`
          : `Action needed: ${input.documentType} is ${statusLabel}`);

  const intro =
    input.audience === "hr"
      ? `A required document for ${input.employeeName} needs attention.`
      : `Hi ${input.recipientName}, your required document needs attention.`;

  const expiryLine = input.expiresAt ? `<p>Expiry date: <strong>${input.expiresAt}</strong></p>` : "";

  let docLine = "";
  let docLineText = "";

  if (input.status === "expiring" && input.remainingDays !== undefined && input.remainingDays !== null) {
    docLine = input.audience === "hr"
      ? `Their <strong>${input.documentType}</strong> ${displayLabel}.`
      : `Your <strong>${input.documentType}</strong> ${displayLabel}.`;
    docLineText = input.audience === "hr"
      ? `Their ${input.documentType} ${displayLabel}.`
      : `Your ${input.documentType} ${displayLabel}.`;
  } else {
    docLine = `<strong>${input.documentType}</strong> is currently <strong>${statusLabel}</strong>.`;
    docLineText = `${input.documentType} is ${statusLabel}.`;
  }

  const html = `
    <div style="font-family: sans-serif; line-height: 1.5; color: #111;">
      <p>${intro}</p>
      <p>${docLine}</p>
      ${expiryLine}
      <p>Please sign in to Hirix HR and upload or renew the document if required.</p>
    </div>
  `.trim();

  const text = [
    intro,
    docLineText,
    input.expiresAt ? `Expiry date: ${input.expiresAt}` : "",
    "Please sign in to Hirix HR and upload or renew the document if required.",
  ]
    .filter(Boolean)
    .join("\n");

  return { subject, html, text };
}

export type DocumentComplianceDigestItem = {
  employeeName: string;
  documentType: string;
  status: string;
  expiresAt?: string | null;
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function buildDocumentComplianceDigestEmail(input: {
  recipientName: string;
  items: DocumentComplianceDigestItem[];
}) {
  const total = input.items.length;
  const uniqueEmployees = new Set(input.items.map((item) => item.employeeName)).size;
  const previewItems = input.items.slice(0, 50);
  const remaining = total - previewItems.length;

  const subject = `Document compliance digest: ${total} missing document${total === 1 ? "" : "s"} (${uniqueEmployees} employee${uniqueEmployees === 1 ? "" : "s"})`;

  const intro = `Hi ${input.recipientName}, here is your bi-weekly summary of missing required employee documents in Hirix HR.`;

  const rowsHtml = previewItems
    .map(
      (item) =>
        `<tr>
          <td style="padding:8px 10px;border-bottom:1px solid #e4e9e1;font-weight:600;">${escapeHtml(item.employeeName)}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #e4e9e1;">${escapeHtml(item.documentType)}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #e4e9e1;color:#991b1b;font-weight:600;">${escapeHtml(item.status)}</td>
        </tr>`,
    )
    .join("");

  const overflowHtml =
    remaining > 0
      ? `<p style="color:#566a5f;font-size:13px;">…and ${remaining} more item${remaining === 1 ? "" : "s"}. Sign in to Hirix HR to view the full compliance matrix.</p>`
      : "";

  const html = `
    <div style="font-family:sans-serif;line-height:1.5;color:#142b1f;max-width:640px;">
      <p>${escapeHtml(intro)}</p>
      <p style="font-size:13px;color:#566a5f;"><strong>${total}</strong> missing document${total === 1 ? "" : "s"} across <strong>${uniqueEmployees}</strong> employee${uniqueEmployees === 1 ? "" : "s"} (sent once every 2 weeks).</p>
      <table style="width:100%;border-collapse:collapse;font-size:13px;margin:12px 0;">
        <thead>
          <tr style="background:#f6f7f4;text-align:left;">
            <th style="padding:8px 10px;border-bottom:1px solid #e4e9e1;">Employee</th>
            <th style="padding:8px 10px;border-bottom:1px solid #e4e9e1;">Document</th>
            <th style="padding:8px 10px;border-bottom:1px solid #e4e9e1;">Status</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      ${overflowHtml}
      <p>Please sign in to Hirix HR → Documents → Compliance to review or upload missing records.</p>
    </div>
  `.trim();

  const text = [
    intro,
    `${total} missing document(s) across ${uniqueEmployees} employee(s):`,
    ...previewItems.map((item) => `- ${item.employeeName}: ${item.documentType} (${item.status})`),
    remaining > 0 ? `...and ${remaining} more.` : "",
    "Please sign in to Hirix HR → Documents → Compliance to review or upload missing records.",
  ]
    .filter(Boolean)
    .join("\n");

  return { subject, html, text };
}
