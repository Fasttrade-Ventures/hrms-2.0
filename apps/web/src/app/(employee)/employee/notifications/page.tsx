import { EmployeeInbox } from "@/components/employee/employee-inbox";
import { getNotificationTabCounts, listUserNotifications } from "@/lib/notifications/inbox";
import { orgTimezoneForCountry, orgLocalDateString } from "@/lib/datetime/org-timezone";
import { getOrganizationCountry } from "@/lib/hr/organization";

interface PageProps {
  searchParams: Promise<{ page?: string; tab?: string; filter?: string }>;
}

export default async function Page({ searchParams }: PageProps) {
  const params = await searchParams;
  const requested = Number(params.page);
  const page = Number.isSafeInteger(requested) && requested > 0 ? requested : 1;
  const tab = params.tab ?? "all";
  const filter = params.filter ?? "all";
  const unreadOnly = filter === "unread";

  const [notificationsResult, counts, country] = await Promise.all([
    listUserNotifications(tab, page, 10, unreadOnly),
    getNotificationTabCounts(true),
    getOrganizationCountry(),
  ]);
  const timeZone = orgTimezoneForCountry(country, null);

  return (
    <EmployeeInbox
      activeTab={tab}
      unreadOnly={unreadOnly}
      timeZone={timeZone}
      today={orgLocalDateString(new Date(), timeZone)}
      notifications={notificationsResult.notifications}
      page={page}
      pageSize={10}
      tabCounts={counts}
      total={notificationsResult.total}
    />
  );
}
