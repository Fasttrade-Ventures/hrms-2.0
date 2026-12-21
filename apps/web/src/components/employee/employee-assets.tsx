"use client";

import { Headphones, KeyRound, Laptop, Monitor, Package, Smartphone } from "./workplace";
import type { MyAssetRow } from "@/lib/assets/types";
import { workplaceDate } from "./workplace";
import { WorkplaceLibrary } from "./workplace-library";

function assetIcon(name: string) {
  if (/laptop|notebook|macbook/i.test(name)) return Laptop;
  if (/monitor|display/i.test(name)) return Monitor;
  if (/headset|headphones/i.test(name)) return Headphones;
  if (/card|key/i.test(name)) return KeyRound;
  if (/phone|mobile/i.test(name)) return Smartphone;
  return Package;
}

export function EmployeeAssets({ assets }: { assets: MyAssetRow[] }) {
  const items = assets.map((asset) => {
    const statuses = [];
    if (!asset.acknowledgedAt) statuses.push("To confirm");
    if (asset.hasOpenRequest) statuses.push("Request pending");
    if (!statuses.length) statuses.push("Acknowledged");
    return {
      id: asset.id,
      title: asset.name,
      category: asset.categoryName,
      reference: asset.serialNumber || "—",
      detail: workplaceDate(asset.assignedAt),
      href: `/employee/assets/${asset.id}`,
      statuses,
      icon: assetIcon(`${asset.categoryName} ${asset.name}`),
    };
  });
  const pending = items.filter((item) => item.statuses.includes("To confirm"));
  const focus = pending[0];
  return (
    <WorkplaceLibrary
      title="My assets"
      description="Check your assigned equipment and outstanding requests."
      library="Your equipment"
      columns={["Asset", "Serial number", "Issued", "Status"]}
      searchLabel="Search assets"
      empty="No assets assigned. Your equipment will appear here once issued."
      items={items}
      focus={focus}
      prompt={`Issued on ${focus?.detail}. Confirm receipt after checking the ${focus?.reference === "—" ? "asset details" : "serial number"}.`}
      action="Review asset"
    >
      <div className="tl-head">
        <h2>Assigned assets</h2>
        <span className="wp-icon">
          <Laptop />
        </span>
      </div>
      <p>
        <strong>{items.length}</strong> {items.length === 1 ? "item" : "items"}
      </p>
      <div className="tl-head">
        <small>Awaiting confirmation</small>
        <b>{pending.length}</b>
      </div>
      <div className="tl-head">
        <small>Pending requests</small>
        <b>{assets.filter((a) => a.hasOpenRequest).length}</b>
      </div>
    </WorkplaceLibrary>
  );
}
