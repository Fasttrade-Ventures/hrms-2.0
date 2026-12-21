import { DetailPage } from "@/components/employee/detail";
import { DetailAttachment } from "@/components/employee/detail-actions";
import Link from "next/link";
import { notFound } from "next/navigation";

import { AnnouncementRead } from "@/components/employee/employee-announcements";
import { workplaceDate, WorkplaceIcon } from "@/components/employee/workplace";
import { Calendar, ChevronRight, Megaphone } from "@/components/portal/product-icons";
import { RichText } from "@/components/ui/rich-text";
import { getAnnouncementViewer, listVisibleAnnouncements } from "@/lib/announcements/queries";
import { requireEmployeeContext } from "@/lib/employee/leave";
import { requireModule } from "@/lib/entitlements";

function ArticleBody({ body }: { body: string }) {
  // Keep rich text intact. For plain text, emphasize an explicit deadline without inventing a date.
  if (!body.trim() || body.includes("<"))
    return <RichText className="wp-body" empty="No content." value={body} />;
  return (
    <div className="wp-body">
      {body.split(/\r?\n\s*\r?\n/).map((paragraph, index) => {
        const deadline =
          /\b(deadline|cut-off|submit\b.*\bby|tarikh akhir)\b/i.test(paragraph) &&
          /\d/.test(paragraph);
        return deadline ? (
          <div key={index} className="tl-calc mb-5">
            <Calendar />
            <b className="whitespace-pre-wrap">{paragraph}</b>
          </div>
        ) : (
          <p className="whitespace-pre-wrap" key={index}>
            {paragraph}
          </p>
        );
      })}
    </div>
  );
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireModule("announcements");
  const { id } = await params;
  const { organizationId, session, employeeId } = await requireEmployeeContext();
  const viewer = await getAnnouncementViewer({
    organizationId,
    employeeId,
    roles: session.membership.roles,
  });
  const visible = await listVisibleAnnouncements({ organizationId, viewer });
  const announcement = visible.find((item) => item.id === id);
  if (!announcement) notFound();
  const related = visible.filter((item) => item.id !== id).slice(0, 3);

  return (
    <DetailPage
      title={announcement.title}
      back={["Back to Announcements", "/employee/announcements"]}
      action={<AnnouncementRead key={id} id={id} />}
      subtitle={
        <div className="tl-row flex-wrap">
          {announcement.isPinned && (
            <span className="wp-pin">
              <WorkplaceIcon name="pin" />
              Pinned
            </span>
          )}{" "}
          Human Resources ·{" "}
          {workplaceDate(
            announcement.postedAt ?? announcement.displayFrom ?? announcement.createdAt,
          )}
          {announcement.displayUntil &&
            ` · Visible until ${workplaceDate(announcement.displayUntil)}`}
        </div>
      }
    >
      <article className={`tl-card wp-story ${related.length ? "" : "tl-wide"}`}>
        <ArticleBody body={announcement.body} />
        {announcement.attachments.length > 0 && (
          <section>
            <h2 className="ed-rule">
              Attachment{announcement.attachments.length === 1 ? "" : "s"}
            </h2>
            {announcement.attachments.map((file) => (
              <DetailAttachment key={file.fileId} id={file.fileId} name={file.fileName} />
            ))}
          </section>
        )}
      </article>
      {related.length > 0 && (
        <section className="tl-card self-start !pb-2">
          <h2 className="mb-2">Other announcements</h2>
          {related.map((item) => (
            <Link
              className="wp-task"
              href={`/employee/announcements/${item.id}`}
              prefetch={false}
              key={item.id}
            >
              <span className="wp-icon">
                <Megaphone />
              </span>
              <span>
                <b>{item.title}</b>
                <small>{workplaceDate(item.postedAt ?? item.displayFrom ?? item.createdAt)}</small>
              </span>
              <ChevronRight />
            </Link>
          ))}
        </section>
      )}
    </DetailPage>
  );
}
