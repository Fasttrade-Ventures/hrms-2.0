"use client";
import { useTransition, useState } from "react";
import { AlertCircle, Check } from "@/components/portal/product-icons";
import { TimeDialog } from "../time-leave";
import { DetailPage, DetailCard, Fact } from "../detail";
import { workplaceDate, ChevronRight, WorkplaceIcon, Package, ShieldCheck } from "../workplace";
import type { MyAssetDetail } from "@/lib/assets/types";
import {
  acknowledgeAssetAction,
  createAssetRequestAction,
  type HrActionState,
} from "@/app/(hr)/hr/assets/actions";

const options = [
  { kind: "issue", label: "Report an issue", text: "Damage or malfunction", icon: <AlertCircle /> },
  {
    kind: "return",
    label: "Request return",
    text: "Hand this item back",
    icon: <WorkplaceIcon name="back" />,
  },
  {
    kind: "replacement",
    label: "Request replacement",
    text: "Ask for a different item",
    icon: <Package />,
  },
] as const;
export function EmployeeAssetDetail({ asset }: { asset: MyAssetDetail }) {
  const [open, setOpen] = useState<"receipt" | (typeof options)[number]["kind"] | null>(null);
  const [state, setState] = useState<HrActionState>({});
  const [pending, start] = useTransition();
  const receipt = open === "receipt";
  const title = receipt
    ? "Confirm receipt"
    : (options.find((item) => item.kind === open)?.label ?? "Asset request");
  const close = () => {
    setOpen(null);
    setState({});
  };
  const received = !!asset.acknowledgedAt;
  const status = asset.hasOpenRequest ? "Request pending" : received ? "Confirmed" : "To confirm";
  return (
    <DetailPage
      back={["Back to My assets", "/employee/assets"]}
      title={asset.name}
      subtitle={[asset.categoryName, asset.serialNumber].filter(Boolean).join(" · ")}
      action={
        <span className={`tl-status ${received && !asset.hasOpenRequest ? "good" : "waiting"}`}>
          {status}
        </span>
      }
    >
      <DetailCard title="Asset details" icon={<Package />}>
        <Fact label="Serial number">{asset.serialNumber}</Fact>
        <Fact label="Issued">{workplaceDate(asset.assignedAt)}</Fact>
        <Fact label="Condition">
          <span className="capitalize">{asset.condition ?? "—"}</span>
        </Fact>
        {asset.warrantyExpiresOn && (
          <Fact label="Warranty expires">{workplaceDate(asset.warrantyExpiresOn)}</Fact>
        )}
        {!!asset.fieldSchema.length && <h3 className="ed-rule">Specifications</h3>}
        {asset.fieldSchema.map((field) => (
          <Fact key={field.key} label={field.label}>
            {String(asset.customValues[field.key] ?? "—")}
          </Fact>
        ))}
      </DetailCard>
      <div className="tl-rail">
        {state.success && (
          <div className="tl-calc" role="status">
            {state.success}
          </div>
        )}
        <DetailCard
          title={received ? "Receipt confirmed" : "Confirm receipt"}
          icon={<ShieldCheck />}
          highlight
        >
          <p className="ed-copy">
            {received
              ? `You acknowledged this asset on ${workplaceDate(asset.acknowledgedAt)}.`
              : "Check the serial number and condition before confirming you received this item."}
          </p>
          {!received && (
            <button type="button" className="tl-primary" onClick={() => setOpen("receipt")}>
              <Check />
              Confirm receipt
            </button>
          )}
        </DetailCard>
        <DetailCard title="Asset requests">
          {asset.hasOpenRequest ? (
            <div className="tl-calc">Your request is awaiting review.</div>
          ) : (
            options.map((option) => (
              <button className="wp-task" key={option.kind} onClick={() => setOpen(option.kind)}>
                <span className="wp-icon">{option.icon}</span>
                <span>
                  <b>{option.label}</b>
                  <small>{option.text}</small>
                </span>
                <ChevronRight />
              </button>
            ))
          )}
        </DetailCard>
      </div>
      {open && (
        <TimeDialog title={title} busy={pending} close={close}>
          <div className="tl-calc">
            {[asset.name, asset.serialNumber].filter(Boolean).join(" · ")}
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (pending) return;
              const data = new FormData(event.currentTarget);
              start(async () => {
                const result = receipt
                  ? await acknowledgeAssetAction(asset.assignmentId, asset.id, {}, data)
                  : await createAssetRequestAction(asset.id, {}, data);
                setState(result);
                if (!result.error) setOpen(null);
              });
            }}
          >
            {receipt ? (
              <p>Confirm you received this asset in working order.</p>
            ) : (
              <>
                <input type="hidden" name="kind" value={open} />
                <label className="tl-field">
                  Message (optional)
                  <textarea rows={3} name="message" disabled={pending} />
                </label>
              </>
            )}
            {state.error && (
              <p role="alert" className="tl-error">
                {state.error}
              </p>
            )}
            <div className="tl-actions ed-buttons">
              <button type="button" className="tl-outline" disabled={pending} onClick={close}>
                Cancel
              </button>
              <button type="submit" className="tl-primary" disabled={pending}>
                {pending ? "Submitting…" : receipt ? title : "Submit request"}
              </button>
            </div>
          </form>
        </TimeDialog>
      )}
    </DetailPage>
  );
}
