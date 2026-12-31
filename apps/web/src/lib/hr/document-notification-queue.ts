import { queueNotification } from "@/lib/notifications/queue";

type ComplianceAudience = "employee" | "hr";
type ComplianceChannel = "email" | "in_app";

export async function queueDocumentComplianceNotice(input: {
  organizationId: string;
  recipientUserId: string;
  audience: ComplianceAudience;
  payload: Record<string, unknown>;
  idempotencyKey: string;
  channels?: ComplianceChannel[];
  templateOverride?: string;
}): Promise<void> {
  const template =
    input.templateOverride ??
    (input.audience === "hr" ? "document_compliance_hr" : "document_compliance_employee");
  const channels = input.channels ?? ["email", "in_app"];

  await Promise.all(
    channels.map((channel) =>
      queueNotification({
        organizationId: input.organizationId,
        recipientUserId: input.recipientUserId,
        channel,
        template,
        payload: input.payload,
        idempotencyKey: `${input.idempotencyKey}:${channel}`,
      }),
    ),
  );
}
