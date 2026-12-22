import Link from "next/link";
import { notFound } from "next/navigation";

import "@/components/employee/time-leave.css";
import { LetterBody } from "@/components/letters/letter-body";
import { LetterSignForm } from "@/components/letters/letter-sign-form";
import { requireEmployeeContext } from "@/lib/employee/leave";
import {
  getLetterFileUrl,
  getLetterRequestForEmployee,
  letterParagraphs,
  markLetterRequestViewed,
} from "@/lib/letters/signature-requests";
import { formatLetterDate, isOpenStatus } from "@/lib/letters/signature-rules";
import { signLetterFromPortalAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ requestId: string }> }) {
  const { requestId } = await params;
  const { employeeId, organizationId } = await requireEmployeeContext();
  const row = await getLetterRequestForEmployee({ organizationId, employeeId, requestId });
  if (!row) notFound();

  if (row.status === "sent") {
    await markLetterRequestViewed({ organizationId, requestId: row.id, employeeId });
  }

  const open = isOpenStatus(row.status);
  const fileUrl = await getLetterFileUrl(row.document_file_id);
  const signedUrl =
    row.status === "signed" ? await getLetterFileUrl(row.signed_document_file_id) : null;

  return (
    <div className="time-leave">
      <div className="tl-intro">
        <div>
          <h1>{row.title}</h1>
          <p>Sent {formatLetterDate(row.sent_at)} by HR. Read it, then sign below.</p>
        </div>
        <Link className="tl-outline" href="/employee/documents">
          Back to documents
        </Link>
      </div>

      <section className="tl-card letter-card">
        <LetterBody paragraphs={letterParagraphs(row)} />
        {row.details ? (
          <p className="text-sm text-muted-foreground">Details: {row.details}</p>
        ) : null}
        <div className="letter-links">
          {fileUrl ? (
            <a className="text-sm font-medium text-primary underline" href={fileUrl}>
              Download letter (PDF)
            </a>
          ) : null}
          {signedUrl ? (
            <a className="text-sm font-medium text-primary underline" href={signedUrl}>
              Download signed copy (PDF)
            </a>
          ) : null}
        </div>
      </section>

      <section className="tl-card letter-card">
        {open ? (
          <LetterSignForm
            action={signLetterFromPortalAction}
            defaultName={row.employee?.full_name ?? ""}
            hiddenName="requestId"
            hiddenValue={row.id}
          />
        ) : row.status === "signed" ? (
          <p className="text-sm">
            You signed this letter on {formatLetterDate(row.signed_at ?? row.updated_at)}. A signed
            copy is in your documents.
          </p>
        ) : (
          <p className="text-sm">
            This request is {row.status}. Ask HR if you need a new copy to sign.
          </p>
        )}
      </section>
    </div>
  );
}
