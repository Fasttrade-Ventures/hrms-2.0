import Link from "next/link";

import "./letters.css";
import type { LetterRequestRow } from "@/lib/letters/signature-requests";
import { formatLetterDate } from "@/lib/letters/signature-rules";

/** Open e-signature requests for the employee. Shown above their documents. */
export function LettersToSign({ requests }: { requests: LetterRequestRow[] }) {
  if (requests.length === 0) return null;

  return (
    <section className="tl-card letter-card" aria-labelledby="letters-to-sign-title">
      <div>
        <h2 className="text-base font-semibold" id="letters-to-sign-title">
          Letters to sign
        </h2>
        <p className="text-sm text-muted-foreground">
          HR has sent you {requests.length === 1 ? "a letter" : `${requests.length} letters`} that
          need your signature.
        </p>
      </div>
      <ul className="letter-list">
        {requests.map((request) => (
          <li className="letter-list-item" key={request.id}>
            <div>
              <strong>{request.title}</strong>
              <small>
                Sent {formatLetterDate(request.sent_at)} · Sign by{" "}
                {formatLetterDate(request.expires_at)}
              </small>
            </div>
            <Link className="tl-primary" href={`/employee/letters/${request.id}`}>
              Review and sign
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
