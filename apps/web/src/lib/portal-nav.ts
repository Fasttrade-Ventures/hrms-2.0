import type { PortalIconName } from "@/components/portal/portal-icons";
import type { ModuleKey, ProductTier } from "@hrms/platform";
import { isSaasMode } from "@hrms/platform";

export type PortalNavItem = {
  href: string;
  label: string;
  icon: PortalIconName;
  children?: PortalNavItem[];
};

export type PortalNavSection = {
  label?: string;
  initiallyOpen?: boolean;
  items: PortalNavItem[];
};

/** Longest-prefix wins. Unlisted routes are always visible. */
const NAV_MODULE_RULES = [
  { prefix: "/hr/organization/payroll-components", module: "payroll" },
  { prefix: "/hr/organization/statutory-rules", module: "payroll" },
  { prefix: "/hr/organization/pay-groups", module: "payroll" },
  { prefix: "/hr/organization/claim-types", module: "claims" },
  { prefix: "/hr/integrations/bukucloud", module: "integrations" },
  { prefix: "/hr/integrations/api", module: "api" },
  { prefix: "/hr/employees/import", module: "import" },
  { prefix: "/employee/replacement-credit", module: "replacement" },
  { prefix: "/employee/overtime", module: "ot" },
  { prefix: "/employee/claims", module: "claims" },
  { prefix: "/employee/payslips", module: "payroll" },
  { prefix: "/employee/performance", module: "performance" },
  { prefix: "/employee/pulse", module: "performance" },
  { prefix: "/employee/assets", module: "assets" },
  { prefix: "/manager/team-performance", module: "performance" },
  { prefix: "/hr/performance", module: "performance" },
  { prefix: "/hr/pulse", module: "performance" },
  { prefix: "/hr/assets", module: "assets" },
  { prefix: "/hr/analytics", module: "analytics" },
  { prefix: "/hr/recruitment", module: "recruitment" },
  { prefix: "/hr/integrations", module: "integrations" },
  { prefix: "/hr/audit", module: "audit" },
  { prefix: "/hr/payroll", module: "payroll" },
  { prefix: "/hr/announcements", module: "announcements" },
  { prefix: "/hr/calendar", module: "calendar" },
  { prefix: "/hr/documents", module: "documents" },
  { prefix: "/employee/announcements", module: "announcements" },
  { prefix: "/employee/calendar", module: "calendar" },
  { prefix: "/employee/documents", module: "documents" },
  { prefix: "/employee/benefits", module: "benefits" },
  { prefix: "/hr/benefits", module: "benefits" },
  { prefix: "/branch-admin/calendar", module: "calendar" },
  { prefix: "/branch-admin/documents", module: "documents" },
  { prefix: "/director/analytics", module: "analytics" },
  { prefix: "/owner/analytics", module: "analytics" },
  { prefix: "/director/payroll", module: "payroll" },
  { prefix: "/manager/announcements", module: "announcements" },
  { prefix: "/manager/team-calendar", module: "calendar" },
  { prefix: "/manager/team-documents", module: "documents" },
  { prefix: "/manager/team-performance", module: "performance" },
  { prefix: "/employee/learning", module: "learning" },
  { prefix: "/manager/team-learning", module: "learning" },
  { prefix: "/hr/learning", module: "learning" },
  { prefix: "/employee/forms", module: "forms" },
  { prefix: "/hr/forms", module: "forms" },
  { prefix: "/employee/recognition", module: "recognition" },
  { prefix: "/manager/recognition", module: "recognition" },
  { prefix: "/hr/recognition", module: "recognition" },
] as const satisfies ReadonlyArray<{ prefix: string; module: ModuleKey }>;

const PRO_ONLY_NAV_PREFIXES = ["/hr/organization/leave-blackouts", "/hr/organization/rosters"];

export function moduleForNavHref(href: string): ModuleKey | null {
  const sorted = [...NAV_MODULE_RULES].sort((a, b) => b.prefix.length - a.prefix.length);
  const rule = sorted.find((entry) => href === entry.prefix || href.startsWith(`${entry.prefix}/`));
  return rule?.module ?? null;
}

function isNavHrefVisible(
  href: string,
  hasModule: (module: ModuleKey) => boolean,
  tier: ProductTier,
): boolean {
  if (PRO_ONLY_NAV_PREFIXES.some((prefix) => href === prefix || href.startsWith(`${prefix}/`))) {
    return tier !== "core";
  }
  const navModule = moduleForNavHref(href);
  if (!navModule) return true;
  return hasModule(navModule);
}

function filterNavItem(
  item: PortalNavItem,
  hasModule: (module: ModuleKey) => boolean,
  tier: ProductTier,
): PortalNavItem | null {
  const children = item.children
    ?.map((child) => filterNavItem(child, hasModule, tier))
    .filter((child): child is PortalNavItem => child !== null);

  const childList = children?.length ? children : item.children ? [] : undefined;
  const selfVisible = isNavHrefVisible(item.href, hasModule, tier);

  if (!selfVisible && !childList?.length) return null;

  // Hide grouping-only parents when every child is entitlement-filtered out.
  if (item.children?.length && childList?.length === 0) return null;

  return {
    ...item,
    children: childList,
  };
}

export function filterPortalNavSections(
  sections: PortalNavSection[],
  options: {
    hasModule: (module: ModuleKey) => boolean;
    tier: ProductTier;
  },
): PortalNavSection[] {
  return sections
    .map((section) => ({
      ...section,
      items: section.items
        .map((item) => filterNavItem(item, options.hasModule, options.tier))
        .filter((item): item is PortalNavItem => item !== null),
    }))
    .filter((section) => section.items.length > 0);
}

const SPECIALIST_NAV_PREFIXES: Record<string, string> = {
  recruiter: "/hr/recruitment",
  document_custodian: "/hr/documents",
  asset_manager: "/hr/assets",
};

export function filterNavForSpecialist(
  sections: PortalNavSection[],
  roles: readonly string[],
  permissions: readonly string[],
): PortalNavSection[] {
  if (roles.includes("hr_administrator") || roles.includes("organization_owner")) {
    return sections;
  }

  const prefixes = permissions
    .map((permission) => SPECIALIST_NAV_PREFIXES[permission])
    .filter((prefix): prefix is string => Boolean(prefix));
  if (prefixes.length === 0) return sections;

  return sections
    .map((section) => ({
      ...section,
      items: section.items.filter((item) =>
        prefixes.some((prefix) => item.href === prefix || item.href.startsWith(`${prefix}/`)),
      ),
    }))
    .filter((section) => section.items.length > 0);
}

/** Malaysian-only screens: CP8D and EA year-end exports, and KWSP, PERKESO and LHDN rule packs. */
export const MALAYSIA_ONLY_NAV_HREFS: readonly string[] = [
  "/hr/payroll/year-end",
  "/hr/organization/statutory-rules",
];

/** Removes Malaysian-only items (at any depth) when the organization is Australian. */
export function filterNavForCountry(
  sections: PortalNavSection[],
  country: "MY" | "AU" | undefined,
): PortalNavSection[] {
  if (country !== "AU") return sections;
  const prune = (item: PortalNavItem): PortalNavItem | null => {
    if (MALAYSIA_ONLY_NAV_HREFS.includes(item.href)) return null;
    if (!item.children) return item;
    return {
      ...item,
      children: item.children.map(prune).filter((c): c is PortalNavItem => c !== null),
    };
  };
  return sections
    .map((section) => ({
      ...section,
      items: section.items.map(prune).filter((item): item is PortalNavItem => item !== null),
    }))
    .filter((section) => section.items.length > 0);
}

export function getPortalNavSectionsForEntitlements(
  portal: string,
  options: {
    hasModule: (module: ModuleKey) => boolean;
    tier: ProductTier;
    country?: "MY" | "AU";
  },
): PortalNavSection[] {
  let sections = filterNavForCountry(
    filterPortalNavSections(getPortalNavSections(portal), options),
    options.country,
  );

  if (portal === "Platform Admin" && !isSaasMode()) {
    sections = sections
      .map((section) => ({
        ...section,
        items: section.items.filter((item) => item.href !== "/platform/tenants"),
      }))
      .filter((section) => section.items.length > 0);
  }

  return sections;
}

const employeeNav: PortalNavSection[] = [
  {
    items: [{ href: "/employee/dashboard", label: "Home", icon: "dashboard" }],
  },
  {
    label: "Time tracking",
    initiallyOpen: true,
    items: [
      { href: "/employee/attendance", label: "Attendance", icon: "attendance" },
      { href: "/employee/schedule", label: "My schedule", icon: "calendar" },
      { href: "/employee/timesheet", label: "Timesheet", icon: "timesheet" },
      {
        href: "/employee/manual-attendance",
        label: "Manual attendance",
        icon: "manual-attendance",
      },
      { href: "/employee/report-late", label: "Report late", icon: "report-late" },
    ],
  },
  {
    label: "Leave & overtime",
    initiallyOpen: true,
    items: [
      { href: "/employee/leave", label: "Leave", icon: "leave" },
      { href: "/employee/overtime", label: "Overtime", icon: "overtime" },
      {
        href: "/employee/replacement-credit",
        label: "Replacement credit",
        icon: "replacement-credit",
      },
    ],
  },
  {
    label: "Pay & benefits",
    items: [
      { href: "/employee/payslips", label: "Payslips", icon: "payslips" },
      { href: "/employee/claims", label: "Claims", icon: "claims" },
      { href: "/employee/benefits", label: "Benefits", icon: "documents" },
    ],
  },
  {
    label: "Workplace",
    items: [
      { href: "/employee/announcements", label: "Announcements", icon: "announcements" },
      { href: "/employee/recognition", label: "Recognition", icon: "recognition" },
      { href: "/employee/calendar", label: "Calendar", icon: "calendar" },
      { href: "/employee/documents", label: "Documents", icon: "documents" },
      { href: "/employee/policies", label: "Policies", icon: "documents" },
      { href: "/employee/forms", label: "Forms", icon: "documents" },
      { href: "/employee/assets", label: "My assets", icon: "assets" },
    ],
  },
  {
    label: "Growth & feedback",
    items: [
      { href: "/employee/performance", label: "Performance", icon: "performance" },
      { href: "/employee/learning", label: "Learning", icon: "documents" },
      { href: "/employee/pulse", label: "Pulse", icon: "performance" },
    ],
  },
];

const managerNav: PortalNavSection[] = [
  {
    items: [{ href: "/manager/dashboard", label: "Dashboard", icon: "dashboard" }],
  },
  {
    label: "Approvals",
    items: [{ href: "/manager/approvals", label: "Approvals", icon: "approvals" }],
  },
  {
    label: "Workplace",
    items: [{ href: "/manager/announcements", label: "Announcements", icon: "announcements" }],
  },
  {
    label: "My team",
    items: [
      { href: "/manager/team-leave", label: "Team Leave", icon: "team-leave" },
      { href: "/manager/team-attendance", label: "Team Attendance", icon: "team-attendance" },
      { href: "/manager/team-documents", label: "Team Documents", icon: "documents" },
      { href: "/manager/team-calendar", label: "Team Calendar", icon: "team-calendar" },
      { href: "/manager/team-performance", label: "Team Performance", icon: "team-performance" },
      { href: "/manager/team-learning", label: "Team Learning", icon: "documents" },
      { href: "/manager/recognition", label: "Recognition", icon: "recognition" },
    ],
  },
];

/** HR Admin — grouped IA with collapsible submenus (profile lives in topbar). */
const hrNav: PortalNavSection[] = [
  {
    items: [
      { href: "/hr/dashboard", label: "Dashboard", icon: "dashboard" },
      { href: "/hr/operations", label: "Operations", icon: "approvals" },
    ],
  },
  {
    label: "People",
    initiallyOpen: true,
    items: [
      {
        href: "/hr/employees",
        label: "Employees",
        icon: "employees",
        children: [
          { href: "/hr/employees", label: "Directory", icon: "employees" },
          { href: "/hr/employees/create", label: "Add employee", icon: "apply-behalf" },
          { href: "/hr/employees/import", label: "Bulk import", icon: "reports" },
          { href: "/hr/profile-requests", label: "Profile requests", icon: "employees" },
        ],
      },
      { href: "/hr/checklists", label: "Checklists", icon: "documents" },
      { href: "/hr/apply-behalf", label: "Apply on behalf", icon: "apply-behalf" },
      {
        href: "/hr/organization",
        label: "Organization",
        icon: "organization",
        children: [
          { href: "/hr/organization", label: "Overview", icon: "organization" },
          { href: "/hr/organization/branches", label: "Branches", icon: "organization" },
          { href: "/hr/organization/departments", label: "Departments", icon: "team-performance" },
          { href: "/hr/organization/positions", label: "Positions", icon: "organization" },
          { href: "/hr/organization/approval-workflows", label: "Workflows", icon: "approvals" },
        ],
      },
    ],
  },
  {
    label: "Time & attendance",
    items: [
      { href: "/hr/leave", label: "Leave", icon: "leave" },
      { href: "/hr/attendance", label: "Attendance", icon: "attendance" },
      {
        href: "/hr/organization/shifts",
        label: "Schedules & policies",
        icon: "timesheet",
        children: [
          { href: "/hr/organization/shifts", label: "Shifts", icon: "attendance" },
          { href: "/hr/organization/rosters", label: "Rosters", icon: "timesheet" },
          { href: "/hr/organization/holidays", label: "Holidays", icon: "calendar" },
          { href: "/hr/organization/leave-types", label: "Leave types", icon: "leave" },
          { href: "/hr/organization/claim-types", label: "Claim types", icon: "claims" },
          { href: "/hr/organization/leave-blackouts", label: "Blackout periods", icon: "calendar" },
        ],
      },
    ],
  },
  {
    label: "Workplace",
    items: [
      {
        href: "/hr/documents",
        label: "Content",
        icon: "documents",
        children: [
          { href: "/hr/documents", label: "Documents", icon: "documents" },
          { href: "/hr/letters", label: "Letters", icon: "documents" },
          { href: "/hr/policies", label: "Policies", icon: "documents" },
          { href: "/hr/announcements", label: "Announcements", icon: "announcements" },
          { href: "/hr/forms", label: "Forms", icon: "documents" },
          { href: "/hr/calendar", label: "Calendar", icon: "calendar" },
        ],
      },
      {
        href: "/hr/assets",
        label: "Talent",
        icon: "performance",
        children: [
          { href: "/hr/assets", label: "Assets", icon: "assets" },
          { href: "/hr/performance", label: "Performance", icon: "performance" },
          { href: "/hr/pulse", label: "Pulse", icon: "performance" },
          { href: "/hr/learning", label: "Learning", icon: "documents" },
        ],
      },
      { href: "/hr/benefits", label: "Benefits", icon: "documents" },
      { href: "/hr/recognition", label: "Recognition", icon: "recognition" },
    ],
  },
  {
    label: "Payroll & reports",
    initiallyOpen: true,
    items: [
      {
        href: "/hr/payroll",
        label: "Payroll",
        icon: "payroll",
        children: [
          { href: "/hr/payroll", label: "Pay runs", icon: "payroll" },
          { href: "/hr/payroll/new", label: "New pay run", icon: "payroll" },
          { href: "/hr/payroll/year-end", label: "Year-end", icon: "reports" },
          { href: "/hr/organization/pay-groups", label: "Pay groups", icon: "organization" },
          { href: "/hr/organization/payroll-components", label: "Components", icon: "payroll" },
          { href: "/hr/organization/statutory-rules", label: "Statutory rules", icon: "reports" },
        ],
      },
      { href: "/hr/reports", label: "Reports", icon: "reports" },
      { href: "/hr/audit", label: "Audit log", icon: "audit" },
    ],
  },
  {
    label: "Advanced",
    items: [
      { href: "/hr/recruitment", label: "Recruitment", icon: "employees" },
      { href: "/hr/analytics", label: "Analytics", icon: "reports" },
      {
        href: "/hr/integrations",
        label: "Integrations",
        icon: "organization",
        children: [
          { href: "/hr/integrations/webhooks", label: "Webhooks", icon: "organization" },
          { href: "/hr/integrations/api", label: "Developer API", icon: "organization" },
        ],
      },
    ],
  },
];

const authNav: PortalNavSection[] = [
  {
    items: [
      { href: "/auth/login", label: "Login", icon: "login" },
      { href: "/auth/forgot-password", label: "Forgot password", icon: "forgot-password" },
      { href: "/auth/reset-password", label: "Reset password", icon: "reset-password" },
      { href: "/auth/activate", label: "Activate account", icon: "activate" },
      { href: "/auth/register", label: "Register organization", icon: "register" },
    ],
  },
];

export function getPortalNavSections(portal: string): PortalNavSection[] {
  switch (portal) {
    case "Auth":
      return authNav;
    case "Employee":
      return employeeNav;
    case "Manager":
      return managerNav;
    case "HR Administrator":
      return hrNav;
    case "Branch Admin":
      return [
        {
          items: [
            { href: "/branch-admin/dashboard", label: "Dashboard", icon: "dashboard" },
            { href: "/branch-admin/employees", label: "Employees", icon: "employees" },
            { href: "/branch-admin/documents", label: "Documents", icon: "documents" },
            { href: "/branch-admin/calendar", label: "Calendar", icon: "calendar" },
            { href: "/branch-admin/apply-behalf", label: "Apply on behalf", icon: "apply-behalf" },
            { href: "/branch-admin/reports", label: "Reports", icon: "reports" },
          ],
        },
      ];
    case "Director":
      return [
        {
          items: [
            { href: "/director/dashboard", label: "Dashboard", icon: "dashboard" },
            { href: "/director/analytics", label: "Analytics", icon: "reports" },
            { href: "/director/reports", label: "Reports", icon: "reports" },
            { href: "/director/payroll", label: "Payroll", icon: "payroll" },
          ],
        },
      ];
    case "Organization Owner":
      return [
        {
          items: [
            { href: "/owner/dashboard", label: "Dashboard", icon: "dashboard" },
            { href: "/owner/analytics", label: "Analytics", icon: "reports" },
            ...(isSaasMode()
              ? [{ href: "/owner/billing", label: "Billing", icon: "payroll" as const }]
              : []),
            { href: "/owner/settings", label: "Module settings", icon: "organization" },
          ],
        },
      ];
    case "Platform Admin":
      return [
        {
          items: [
            { href: "/platform/dashboard", label: "Dashboard", icon: "dashboard" },
            { href: "/platform/tenants", label: "Tenants", icon: "organization" },
          ],
        },
      ];
    case "Auditor":
      return [
        {
          items: [
            { href: "/auditor/audit", label: "Audit log", icon: "audit" },
            { href: "/auditor/reports", label: "Reports", icon: "reports" },
          ],
        },
      ];
    default:
      return [];
  }
}

function flattenNavItems(items: PortalNavItem[]): PortalNavItem[] {
  return items.flatMap((item) => {
    const self = [{ href: item.href, label: item.label, icon: item.icon }];
    return item.children?.length ? [...self, ...flattenNavItems(item.children)] : self;
  });
}

/** Flat list for active-path / page-title lookups (includes nested children). */
export function getPortalNav(portal: string): PortalNavItem[] {
  return getPortalNavSections(portal).flatMap((section) => flattenNavItems(section.items));
}

/** Prefer the most specific (longest) matching href for page titles. */
export function resolvePortalNavLabel(
  portal: string,
  pathname: string,
  sections?: PortalNavSection[],
): string | undefined {
  if (pathname.endsWith("/notifications")) {
    return "Notifications";
  }

  if (pathname.endsWith("/profile/security")) {
    return "Security";
  }

  if (pathname.endsWith("/profile")) {
    return "Profile";
  }

  const navItems = sections
    ? sections.flatMap((section) => flattenNavItems(section.items))
    : getPortalNav(portal);

  const matches = navItems
    .filter((item) => {
      if (pathname === item.href) return true;
      if (item.href.endsWith("/dashboard")) return pathname === item.href;
      return pathname.startsWith(`${item.href}/`);
    })
    .sort((a, b) => b.href.length - a.href.length);

  return matches[0]?.label;
}

export function getPortalLabel(portal: string): string {
  return portal;
}

const EMPLOYEE_MOBILE_TAB_HREFS = new Set([
  "/employee/dashboard",
  "/employee/leave",
  "/employee/attendance",
  "/employee/payslips",
]);

/** Phone More sheet: every employee sidebar destination that is not already a tab, plus Profile. */
export function getEmployeeMobileMoreItems(options?: {
  hasModule?: (module: ModuleKey) => boolean;
}): PortalNavItem[] {
  const sidebarItems = getPortalNav("Employee").filter(
    (item) => !EMPLOYEE_MOBILE_TAB_HREFS.has(item.href),
  );
  const visible = options?.hasModule
    ? sidebarItems.filter((item) => {
        const navModule = moduleForNavHref(item.href);
        return navModule ? options.hasModule!(navModule) : true;
      })
    : sidebarItems;

  return [...visible, { href: "/employee/profile", label: "Profile", icon: "profile" }];
}

const HR_MOBILE_TAB_HREFS = new Set(["/hr/dashboard", "/hr/employees", "/hr/leave", "/hr/payroll"]);

/** Top-level HR destinations that do not already have a phone tab. */
export function getHrMobileMoreItems(options?: {
  hasModule?: (module: ModuleKey) => boolean;
}): Array<Pick<PortalNavItem, "href" | "label" | "icon">> {
  const topLevel = getPortalNavSections("HR Administrator").flatMap((section) => section.items);
  const visible = options?.hasModule
    ? topLevel.filter((item) => {
        const navModule = moduleForNavHref(item.href);
        return navModule ? options.hasModule!(navModule) : true;
      })
    : topLevel;

  return visible
    .filter((item) => !HR_MOBILE_TAB_HREFS.has(item.href))
    .map(({ href, label, icon }) => ({ href, label, icon }));
}

function portalPrefix(portal: string): string {
  switch (portal) {
    case "Manager":
      return "/manager";
    case "HR Administrator":
      return "/hr";
    case "Branch Admin":
      return "/branch-admin";
    case "Director":
      return "/director";
    case "Organization Owner":
      return "/owner";
    case "Platform Admin":
      return "/platform";
    case "Auditor":
      return "/auditor";
    default:
      return "/employee";
  }
}

export function getPortalProfileHref(portal: string): string {
  return `${portalPrefix(portal)}/profile`;
}

export function getPortalSettingsHref(portal: string): string {
  return `${portalPrefix(portal)}/profile/security`;
}

export function notificationsHref(portal: string): string {
  return `${portalPrefix(portal)}/notifications`;
}

export function getPortalIntegrationsHref(portal: string): string | undefined {
  if (portal === "HR Administrator") return "/hr/integrations";
  return undefined;
}

const PORTAL_ROOT_LABELS: Record<string, string> = {
  hr: "HR",
  owner: "Owner",
  employee: "Home",
  manager: "Manager",
  "branch-admin": "Branch",
  director: "Director",
  auditor: "Auditor",
  platform: "Platform",
};

function isIdSegment(segment: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f-]{20,}$/i.test(segment) || /^\d+$/.test(segment);
}

function breadcrumbLabel(segment: string, index: number): string {
  if (index === 0 && PORTAL_ROOT_LABELS[segment]) return PORTAL_ROOT_LABELS[segment];
  if (isIdSegment(segment)) return "Detail";
  return segment
    .split("-")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/** Detail routes only. A portal section such as /hr/employees stays in the shell title. */
export function portalBreadcrumbs(pathname: string): Array<{ href: string; label: string }> {
  const parts = pathname.split("?")[0]?.split("/").filter(Boolean) ?? [];
  if (parts.length < 3) return [];

  const crumbs: Array<{ href: string; label: string }> = [];
  let href = "";
  const isOrgEdit = parts.includes("organization") && parts[parts.length - 1] === "edit";

  parts.forEach((part, index) => {
    href += `/${part}`;
    if (isOrgEdit && isIdSegment(part) && parts[index + 1] === "edit") {
      return;
    }
    crumbs.push({ href, label: breadcrumbLabel(part, index) });
  });
  return crumbs;
}
