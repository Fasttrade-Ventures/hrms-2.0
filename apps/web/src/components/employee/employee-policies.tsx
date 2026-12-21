"use client";

import { useState } from "react";
import { BookOpen, FileCheck2, ShieldCheck } from "./workplace";
import { PolicyAcknowledgeForm } from "@/app/(employee)/employee/policies/acknowledge-form";
import type { PolicyListItem } from "@/lib/policies/service";
import { TimeDialog } from "./time-leave";
import { WorkplaceLibrary } from "./workplace-library";

export function EmployeePolicies({ policies }: { policies: PolicyListItem[] }) {
  const [selected, select] = useState("");
  const policy = policies.find((p) => p.id === selected);
  const items = policies.map((p) => ({
    id: p.id,
    title: p.title,
    reference: `Version ${p.version}`,
    detail: p.requiresSignature ? "Signature" : "Confirmation",
    statuses: [p.acknowledged ? "Acknowledged" : p.requiresSignature ? "To sign" : "To read"],
    icon: p.requiresSignature ? ShieldCheck : BookOpen,
  }));
  const done = policies.filter((p) => p.acknowledged).length;
  const signatures = policies.filter((p) => !p.acknowledged && p.requiresSignature).length;
  const focus =
    items.find((i) => i.statuses.includes("To sign")) ??
    items.find((i) => i.statuses.includes("To read"));
  return (
    <WorkplaceLibrary
      title="Policies"
      description="Read and acknowledge the latest company policies."
      library="Policy library"
      searchLabel="Search policies"
      columns={["Policy", "Version", "Requirement", "Status"]}
      empty="HR has not published any policies for you yet."
      items={items}
      focus={focus}
      open={select}
      prompt={
        signatures
          ? "Read this version and add your signature to acknowledge it."
          : "Read this version and confirm you’ve reviewed it."
      }
      action={signatures ? "Read and sign" : "Read policy"}
      dialog={
        policy && (
          <TimeDialog
            key={`${policy.id}-${policy.version}`}
            title={policy.title}
            close={() => select("")}
          >
            <p>Version {policy.version}</p>
            {policy.fileId ? (
              <a
                className="tl-outline"
                href={`/api/files/${policy.fileId}/download`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <BookOpen />
                Read PDF
              </a>
            ) : (
              <p>No file is attached to this version.</p>
            )}
            {policy.acknowledged ? (
              <p role="status">You have acknowledged this version.</p>
            ) : (
              <PolicyAcknowledgeForm
                policyId={policy.id}
                requiresSignature={policy.requiresSignature}
              />
            )}
          </TimeDialog>
        )
      }
    >
      <div className="tl-head">
        <h2>Your progress</h2>
        <span className="wp-icon">
          <FileCheck2 />
        </span>
      </div>
      <p>
        <strong>
          {done} of {items.length}
        </strong>{" "}
        acknowledged
      </p>
      <div className="h-2 overflow-hidden rounded-full bg-[#edf1eb]">
        <div
          className="h-full rounded-full bg-[#45835a]"
          style={{ width: `${(100 * done) / (items.length || 1)}%` }}
        />
      </div>
      <div className="tl-head">
        <small>Signature required</small>
        <b>{signatures}</b>
      </div>
      <div className="tl-head">
        <small>Read and confirm</small>
        <b>{items.length - done - signatures}</b>
      </div>
    </WorkplaceLibrary>
  );
}
