function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Email asking an employee to sign an HR letter. `signUrl` is omitted when only the portal link is safe to send. */
export function buildLetterSignatureRequestEmail(input: {
  employeeName: string;
  organizationName: string;
  letterTitle: string;
  signUrl?: string;
  portalUrl: string;
  expiresInDays: number;
}): { subject: string; html: string; text: string } {
  const subject = `Please sign: ${input.letterTitle} — ${input.organizationName}`;
  const action = input.signUrl
    ? `Review and sign here: ${input.signUrl}`
    : `Sign it in your employee portal: ${input.portalUrl}`;
  const text = [
    `Hi ${input.employeeName},`,
    "",
    `${input.organizationName} has sent you a letter to sign: ${input.letterTitle}.`,
    "",
    action,
    "",
    `You can also sign it from Documents in your employee portal: ${input.portalUrl}`,
    `This request expires in ${input.expiresInDays} days.`,
  ].join("\n");

  const button = input.signUrl
    ? `<p style="margin: 28px 0;"><a href="${escapeHtml(input.signUrl)}" style="background:#2d5e3a;color:#fff;padding:12px 20px;text-decoration:none;font-weight:600;">Review and sign</a></p>`
    : `<p style="margin: 28px 0;"><a href="${escapeHtml(input.portalUrl)}" style="background:#2d5e3a;color:#fff;padding:12px 20px;text-decoration:none;font-weight:600;">Open my documents</a></p>`;

  const html = `
    <div style="font-family: system-ui, sans-serif; color: #1b3a28; max-width: 560px;">
      <p>Hi ${escapeHtml(input.employeeName)},</p>
      <p><strong>${escapeHtml(input.organizationName)}</strong> has sent you a letter to sign: <strong>${escapeHtml(input.letterTitle)}</strong>.</p>
      ${button}
      <p>You can also sign it from Documents in your employee portal.</p>
      <p style="font-size:13px;color:#7a8f7e;">This request expires in ${input.expiresInDays} days.</p>
    </div>
  `.trim();

  return { subject, html, text };
}

export function buildLetterSignatureReminderEmail(input: {
  employeeName: string;
  organizationName: string;
  letterTitle: string;
  portalUrl: string;
  expiresOn: string;
}): { subject: string; html: string; text: string } {
  const subject = `Reminder: please sign ${input.letterTitle}`;
  const text = [
    `Hi ${input.employeeName},`,
    "",
    `The letter "${input.letterTitle}" from ${input.organizationName} is still waiting for your signature.`,
    `Sign it from Documents in your employee portal: ${input.portalUrl}`,
    "",
    `The request expires on ${input.expiresOn}.`,
  ].join("\n");

  const html = `
    <div style="font-family: system-ui, sans-serif; color: #1b3a28; max-width: 560px;">
      <p>Hi ${escapeHtml(input.employeeName)},</p>
      <p>The letter <strong>${escapeHtml(input.letterTitle)}</strong> from <strong>${escapeHtml(input.organizationName)}</strong> is still waiting for your signature.</p>
      <p style="margin: 28px 0;"><a href="${escapeHtml(input.portalUrl)}" style="background:#2d5e3a;color:#fff;padding:12px 20px;text-decoration:none;font-weight:600;">Open my documents</a></p>
      <p style="font-size:13px;color:#7a8f7e;">The request expires on ${escapeHtml(input.expiresOn)}.</p>
    </div>
  `.trim();

  return { subject, html, text };
}

export function buildLetterSignatureExpiredEmail(input: {
  recipientName: string;
  employeeName: string;
  letterTitle: string;
  organizationName: string;
}): { subject: string; html: string; text: string } {
  const subject = `Signature request expired: ${input.letterTitle}`;
  const text = [
    `Hi ${input.recipientName},`,
    "",
    `${input.employeeName} did not sign "${input.letterTitle}" in time, so the request has expired.`,
    "Open Letters in Hirix HR to send it again if needed.",
  ].join("\n");

  const html = `
    <div style="font-family: system-ui, sans-serif; color: #1b3a28; max-width: 560px;">
      <p>Hi ${escapeHtml(input.recipientName)},</p>
      <p><strong>${escapeHtml(input.employeeName)}</strong> did not sign <strong>${escapeHtml(input.letterTitle)}</strong> in time, so the request has expired.</p>
      <p>Open Letters in ${escapeHtml(input.organizationName)}'s Hirix HR to send it again if needed.</p>
    </div>
  `.trim();

  return { subject, html, text };
}
