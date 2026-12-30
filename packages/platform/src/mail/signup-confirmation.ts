/**
 * Leaves out the name and company typed into the form. Anyone can submit an address they
 * do not own, so that text would let them send their own message from our domain.
 */
export function buildSignupConfirmationEmail({
  confirmationLink,
  validHours,
}: {
  confirmationLink: string;
  validHours: number;
}): { subject: string; html: string; text: string } {
  const subject = "Confirm your email for Hirix HR";
  const intro = "This address was used to register a company on Hirix HR.";
  const action = "Confirm your email to choose a password and create the company.";
  const footer = `The link works for ${validHours} hours. If you didn't register, ignore this email and nothing will be created.`;

  const text = ["Hi,", "", intro, action, "", confirmationLink, "", footer].join("\n");

  const html = `
    <div style="font-family: system-ui, sans-serif; color: #1b3a28; max-width: 560px;">
      <p>Hi,</p>
      <p>${intro} ${action}</p>
      <p style="margin: 32px 0;">
        <a href="${confirmationLink}" style="background:#2d5e3a;color:#fff;padding:12px 20px;text-decoration:none;font-weight:600;">
          Confirm email
        </a>
      </p>
      <p style="font-size:13px;color:#566a5f;">If the button doesn't work, copy this link:<br><span style="word-break:break-all;">${confirmationLink}</span></p>
      <p style="font-size:13px;color:#566a5f;">${footer}</p>
    </div>
  `.trim();

  return { subject, html, text };
}
