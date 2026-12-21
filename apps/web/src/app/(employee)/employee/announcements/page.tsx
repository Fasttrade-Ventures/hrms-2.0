import { EmployeeAnnouncements } from "@/components/employee/employee-announcements";
import {
  getAnnouncementViewer,
  listVisibleAnnouncements,
  toAnnouncementListItem,
} from "@/lib/announcements/queries";
import { getReadAnnouncementIds } from "@/lib/announcements/reads";
import { requireEmployeeContext } from "@/lib/employee/leave";
import { requireModule } from "@/lib/entitlements";

export default async function Page() {
  await requireModule("announcements");
  const { organizationId, session, employeeId } = await requireEmployeeContext();
  const viewer = await getAnnouncementViewer({
    organizationId,
    employeeId,
    roles: session.membership.roles,
  });
  const announcements = await listVisibleAnnouncements({ organizationId, viewer });
  const readIds = await getReadAnnouncementIds(session.user.id);
  const items = announcements.map((announcement) =>
    toAnnouncementListItem(announcement, { isRead: readIds.has(announcement.id) }),
  );
  return <EmployeeAnnouncements items={items} />;
}
