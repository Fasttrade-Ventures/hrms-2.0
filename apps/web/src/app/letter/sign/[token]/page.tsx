import { OfferPublicMessage, OfferPublicShell } from "@/components/offer/offer-public-shell";
import { LetterBody } from "@/components/letters/letter-body";
import { LetterSignForm } from "@/components/letters/letter-sign-form";
import {
  getLetterFileUrl,
  letterParagraphs,
  loadLetterRequestByToken,
  markLetterRequestViewed,
} from "@/lib/letters/signature-requests";
import { signLetterFromLinkAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const check = await loadLetterRequestByToken(token);

  if (!check.ok) {
    return (
      <OfferPublicShell heading="Letter to sign">
        <OfferPublicMessage
          description="This link is no longer valid. It may have been used, withdrawn or expired. Sign from your employee portal, or ask HR to send it again."
          title="This link is no longer valid"
        />
      </OfferPublicShell>
    );
  }

  const { row } = check;
  await markLetterRequestViewed({
    organizationId: row.organization_id,
    requestId: row.id,
    employeeId: row.employee_id,
  });
  const fileUrl = await getLetterFileUrl(row.document_file_id);
  const employeeName = row.employee?.full_name ?? "";

  return (
    <OfferPublicShell heading="Letter to sign">
      <div className="space-y-4 rounded-xl border bg-card p-5">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">{row.title}</h2>
          <p className="text-sm text-muted-foreground">
            Sent{" "}
            {new Date(row.sent_at).toLocaleDateString("en-MY", { timeZone: "Asia/Kuala_Lumpur" })}.
            Please read it, then sign below.
          </p>
        </div>
        <LetterBody paragraphs={letterParagraphs(row)} />
        {fileUrl ? (
          <a className="inline-block text-sm font-medium text-primary underline" href={fileUrl}>
            Download the letter (PDF)
          </a>
        ) : null}
      </div>
      <div className="rounded-xl border bg-card p-5">
        <LetterSignForm
          action={signLetterFromLinkAction}
          defaultName={employeeName}
          hiddenName="token"
          hiddenValue={token}
        />
      </div>
    </OfferPublicShell>
  );
}
