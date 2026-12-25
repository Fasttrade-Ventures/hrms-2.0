"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { EmployeeMobileNav } from "@/components/employee/employee-mobile-nav";
import { EmployeePageSearch } from "@/components/employee/employee-page-search";
import { EmployeeQuickNew } from "@/components/employee/employee-quick-new";
import { ChevronRight } from "@/components/portal/product-icons";
import { HrMobileNav } from "@/components/hr/hr-mobile-nav";
import { HrQuickNew } from "@/components/hr/hr-quick-new";
import { ManagerMobileNav } from "@/components/manager/manager-mobile-nav";
import { OrganizationSwitcher, type OrgSwitcherOption } from "@/components/portal/organization-switcher";
import { PortalAccountMenu } from "@/components/portal/portal-account-menu";
import { CloseIcon, MenuIcon } from "@/components/portal/portal-icons";
import { PortalNavGroup } from "@/components/portal/portal-nav-group";
import {
  PortalBellButton,
  PortalBrand,
  PortalSidebarUserBlock,
} from "@/components/portal/portal-primitives";
import {
  getPortalLabel,
  getPortalNavSections,
  getPortalProfileHref,
  portalBreadcrumbs,
  getPortalSettingsHref,
  notificationsHref,
  resolvePortalNavLabel,
  type PortalNavSection,
} from "@/lib/portal-nav";
import type { ModuleKey } from "@hrms/platform";

import { formatPortalDate, type DisplayCountry } from "@/lib/locale";

function roleHint(portal: string): string | undefined {
  if (portal === "Manager") return "Manager";
  if (portal === "HR Administrator") return "HR Admin";
  if (portal === "Employee") return "Employee";
  return undefined;
}

export function PortalShell({
  portal,
  user,
  pageSubtitle,
  unreadNotificationCount = 0,
  navSections,
  enabledModules,
  integrationsHref,
  orgSwitcher,
  country,
  children,
}: {
  portal: string;
  user?: {
    fullName?: string;
    email?: string;
  };
  pageSubtitle?: string;
  unreadNotificationCount?: number;
  navSections?: PortalNavSection[];
  enabledModules?: ModuleKey[];
  integrationsHref?: string;
  orgSwitcher?: {
    options: OrgSwitcherOption[];
    activeOrganizationId: string;
  } | null;
  country?: DisplayCountry | null;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const employee = portal === "Employee";
  const hr = portal === "HR Administrator";
  const manager = portal === "Manager";
  const owner = portal === "Organization Owner";
  const collapsibleSidebar = portal !== "Auth";
  const headerHasBreadcrumb = employee && /^\/employee\/(dashboard|attendance|schedule|leave|overtime|claims|payslips|documents|announcements(?:\/[^/]+)?|calendar)$/.test(pathname);
  const sections = navSections ?? getPortalNavSections(portal);
  const portalLabel = getPortalLabel(portal);
  const [mobileOpen, setMobileOpen] = useState(false);
  const sidebar = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!collapsibleSidebar) return;
    const active = sidebar.current?.querySelector<HTMLElement>('a[aria-current="page"]');
    const group = active?.closest("details");
    if (group) group.open = true;
    active?.scrollIntoView({ block: "nearest" });
  }, [collapsibleSidebar, pathname]);
  const currentPage = resolvePortalNavLabel(portal, pathname, sections) ?? portalLabel;
  const activeGroupLabel = collapsibleSidebar
    ? sections.find((section) =>
        section.items.some(
          (item) =>
            pathname === item.href ||
            (!item.href.endsWith("/dashboard") && pathname.startsWith(`${item.href}/`)) ||
            item.children?.some((child) => pathname === child.href || pathname.startsWith(`${child.href}/`)),
        ),
      )?.label ?? (hr ? "HR Admin" : manager ? "Manager" : owner ? "Owner" : employee ? "Employee" : portalLabel)
    : portalLabel;
  const crumbs = portalBreadcrumbs(pathname);
  const showMobileNav = portal === "Employee" || portal === "Manager" || portal === "HR Administrator";
  const sidebarUserMuted = portal === "Manager" || portal === "HR Administrator";
  const today = new Date();
  const todayLabel = formatPortalDate(today, country);

  return (
    <div
      className="portal-theme flex h-dvh overflow-hidden bg-[var(--surface-primary)]"
      data-employee={employee || undefined}
      data-hr={hr || undefined}
      data-manager={manager || undefined}
      data-owner={owner || undefined}
    >
      <a
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[60] focus:rounded-md focus:bg-[var(--surface-card)] focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-[var(--foreground-primary)] focus:shadow-[var(--shadow-elevated)]"
        href="#portal-main"
      >
        Skip to content
      </a>
      {mobileOpen ? (
        <button
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-black/30 lg:hidden"
          onClick={() => setMobileOpen(false)}
          type="button"
        />
      ) : null}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex h-dvh w-[248px] shrink-0 flex-col border-r border-[var(--border-primary)] bg-[var(--surface-card)] px-4 py-6 transition-transform lg:static lg:h-full lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="mb-5 flex shrink-0 items-center justify-between px-2">
          <PortalBrand />
          <button
            aria-label="Close navigation"
            className="rounded-[var(--radius-md)] p-2 text-[var(--foreground-secondary)] lg:hidden"
            onClick={() => setMobileOpen(false)}
            type="button"
          >
            <CloseIcon />
          </button>
        </div>

        <nav ref={sidebar} className="min-h-0 flex-1 space-y-2 overflow-y-auto pb-4">
          {sections.map((section) => {
            const links = section.items.map((item) => (
              <PortalNavGroup item={item} key={item.href} onNavigate={() => setMobileOpen(false)} pathname={pathname} />
            ));
            if (collapsibleSidebar && section.label) {
              return (
                <details key={section.label} className="group" open={section.initiallyOpen}>
                  <summary className="flex cursor-pointer list-none items-center justify-between rounded-lg px-3 font-semibold text-[var(--foreground-secondary)] hover:bg-[var(--surface-muted)] focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)]">
                    {section.label}
                    <ChevronRight className="size-4 transition-transform group-open:rotate-90" />
                  </summary>
                  {links}
                </details>
              );
            }
            return (
              <div className="space-y-0.5" key={section.label ?? section.items[0]?.href}>
                {section.label ? (
                  <p className="px-3 pb-0.5 pt-3 text-[11px] font-medium text-[var(--foreground-muted)] first:pt-1">
                    {section.label}
                  </p>
                ) : null}
                {links}
              </div>
            );
          })}
        </nav>

        {!employee && <div className="shrink-0 border-t border-[var(--border-primary)] pt-3">
          <PortalSidebarUserBlock
            email={user?.email}
            muted={sidebarUserMuted}
            name={user?.fullName}
            roleHint={roleHint(portal)}
          />
        </div>}
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex h-16 shrink-0 items-center justify-between border-b border-[var(--border-primary)] bg-[var(--surface-card)] px-4 sm:px-8">
          <div className="flex items-center gap-3">
            {showMobileNav ? (
              <>
                <div className="lg:hidden">
                  <PortalBrand />
                </div>
                <div className="hidden lg:block">
                  {collapsibleSidebar ? (
                    <p className="flex items-center gap-2 text-sm text-[var(--foreground-muted)]">
                      {activeGroupLabel} <ChevronRight className="size-4" />
                      <span className="font-semibold text-[var(--foreground-primary)]">{currentPage}</span>
                    </p>
                  ) : <p className="text-lg font-semibold text-[var(--foreground-primary)]">{currentPage}</p>}
                  {pageSubtitle ? (
                    <p className="text-xs text-[var(--foreground-muted)]">{pageSubtitle}</p>
                  ) : null}
                </div>
              </>
            ) : (
              <>
                <button
                  aria-label="Open navigation"
                  className="rounded-[var(--radius-md)] p-2 text-[var(--foreground-secondary)] lg:hidden"
                  onClick={() => setMobileOpen(true)}
                  type="button"
                >
                  <MenuIcon />
                </button>
                <div>
                  <p className="text-lg font-semibold text-[var(--foreground-primary)]">{currentPage}</p>
                  {pageSubtitle ? (
                    <p className="text-xs text-[var(--foreground-muted)]">{pageSubtitle}</p>
                  ) : null}
                </div>
              </>
            )}
          </div>
          <div className={`flex items-center sm:gap-4 ${employee ? "gap-0" : "gap-3"}`}>
            {orgSwitcher ? (
              <OrganizationSwitcher
                activeOrganizationId={orgSwitcher.activeOrganizationId}
                options={orgSwitcher.options}
              />
            ) : null}
            {employee ? (
              <div className="flex items-center gap-2">
                <EmployeePageSearch sections={sections} />
                <EmployeeQuickNew enabledModules={enabledModules} />
              </div>
            ) : hr ? (
              <div className="flex items-center gap-2">
                <EmployeePageSearch sections={sections} />
                <HrQuickNew enabledModules={enabledModules} />
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <EmployeePageSearch sections={sections} />
                <p className="hidden text-[13px] text-[var(--foreground-muted)] xl:block">{todayLabel}</p>
              </div>
            )}
            <PortalBellButton href={notificationsHref(portal)} unreadCount={unreadNotificationCount} />
            <PortalAccountMenu
              email={user?.email}
              integrationsHref={integrationsHref}
              name={user?.fullName}
              subtitle={employee ? "Employee" : undefined}
              profileHref={getPortalProfileHref(portal)}
              settingsHref={getPortalSettingsHref(portal)}
            />
          </div>
        </header>

        <main
          className={`min-h-0 flex-1 min-w-0 overflow-x-hidden overflow-y-auto ${showMobileNav ? "pb-24 lg:pb-8" : ""}`}
          id="portal-main"
          tabIndex={-1}
        >
          <div className={employee ? "min-w-0 w-full px-4 py-6 sm:px-6 sm:py-6 lg:px-8" : "mx-auto min-w-0 w-full max-w-[1440px] px-4 py-5 sm:px-6 sm:py-6 lg:px-8"}>
            {!headerHasBreadcrumb && crumbs.length > 0 ? (
              <nav aria-label="Breadcrumb" className="mb-4">
                <ol className="flex flex-wrap items-center gap-1 text-xs text-[var(--foreground-muted)]">
                  {crumbs.map((crumb, index) => (
                    <li className="flex items-center gap-1" key={crumb.href}>
                      {index > 0 ? <span aria-hidden="true">/</span> : null}
                      {index === crumbs.length - 1 ? (
                        <span aria-current="page" className="font-medium text-[var(--foreground-secondary)]">
                          {crumb.label}
                        </span>
                      ) : (
                        <Link className="hover:text-[var(--accent-primary)]" href={crumb.href}>
                          {crumb.label}
                        </Link>
                      )}
                    </li>
                  ))}
                </ol>
              </nav>
            ) : null}
            {children}
          </div>
        </main>
        {portal === "Employee" ? <EmployeeMobileNav enabledModules={enabledModules} /> : null}
        {portal === "Manager" ? <ManagerMobileNav enabledModules={enabledModules} /> : null}
        {portal === "HR Administrator" ? <HrMobileNav enabledModules={enabledModules} /> : null}
      </div>
    </div>
  );
}
