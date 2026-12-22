import { PortalIcon } from "@/components/portal/portal-icons";

type FormAnswerRow = { label: string; value: string; fileId?: string };

/** Answers sent with a custom form approval, shown under the question HR wrote. */
export function formAnswerRows(payload: Record<string, unknown>): FormAnswerRow[] | null {
  if (!Array.isArray(payload.answers)) return null;
  return payload.answers.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const row = item as Record<string, unknown>;
    if (typeof row.label !== "string") return [];
    return [
      {
        label: row.label,
        value: typeof row.value === "string" ? row.value : "—",
        ...(typeof row.fileId === "string" && /^[0-9a-f-]{36}$/i.test(row.fileId)
          ? { fileId: row.fileId }
          : {}),
      },
    ];
  });
}

export function FormAnswers({ rows }: { rows: FormAnswerRow[] }) {
  return (
    <>
      {rows.map((row, index) => (
        <div
          className="rounded-[var(--radius-md)] bg-[var(--surface-muted)] px-3 py-2.5"
          key={index}
        >
          <dt className="text-xs text-[var(--foreground-muted)]">{row.label}</dt>
          <dd className="mt-1 font-medium break-words whitespace-pre-wrap text-[var(--foreground-primary)]">
            {row.fileId ? (
              <a
                className="inline-flex items-center gap-2 text-[var(--accent-primary)] hover:underline"
                href={`/api/files/${row.fileId}/download`}
                rel="noopener noreferrer"
                target="_blank"
              >
                <PortalIcon name="documents" className="h-4 w-4" />
                {row.value}
              </a>
            ) : (
              row.value
            )}
          </dd>
        </div>
      ))}
    </>
  );
}
