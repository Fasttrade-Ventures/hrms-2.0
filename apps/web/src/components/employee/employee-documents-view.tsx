"use client";

import { startTransition, useActionState, useRef, useState } from "react";
import { ChevronRight, FileText, Clock } from "@/components/portal/product-icons";
import { HistoryFilter, TimeDialog } from "./time-leave";
import { workplaceDate, WorkplaceIcon, WorkplaceSearch } from "./workplace";

import { uploadMyDocumentAction, type EmployeeDocumentActionState } from "@/app/(employee)/employee/documents/actions";
import type { MyDocumentComplianceSummary, MyDocumentRow } from "@/lib/employee/documents";

const initialState: EmployeeDocumentActionState = {};

export function EmployeeDocumentsView({
  documents,
  summary,
  defaultType,
}: {
  documents: MyDocumentRow[];
  summary: MyDocumentComplianceSummary;
  defaultType?: string;
}) {
  const { total, missing, expiring, uploadableTypes } = summary;
  const [choice, setChoice] = useState(defaultType);
  const type = uploadableTypes.find(item => item.name === choice) ?? uploadableTypes[0];
  const [review, setReview] = useState<FormData | null>(null);
  const [fileName, setFileName] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [changed, setChanged] = useState(false);
  const select = useRef<HTMLSelectElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState(async (prev: EmployeeDocumentActionState, data: FormData) => {
    const result = await uploadMyDocumentAction(prev, data);
    if (result.success) {
      form.current?.reset();
      setFileName("");
      setFilter("");
      setQuery("");
    }
    return result;
  }, initialState);
  const visible = documents.filter(doc =>
    (!filter || doc.complianceStatus === filter) &&
    `${doc.documentType} ${doc.fileName}`.toLowerCase().includes(query.trim().toLowerCase()));
  const expiringDocs = documents.filter(doc => doc.complianceStatus === "expiring");

  return (
    <div className="time-leave workplace">
      <div className="tl-intro">
        <div><h1>Documents</h1><p>Manage your HR files and required uploads.</p></div>
        <a className="tl-outline" href="#library"><WorkplaceIcon name="folder" />My documents</a>
      </div>
      {!pending && !changed && (state.success || state.error) && (
        <p role={state.error ? "alert" : "status"} className={`tl-wide ${state.error ? "tl-error" : "tl-calc"}`}>
          {state.error || state.success}
        </p>
      )}
      {type && (
        <form ref={form} className="tl-form tl-card" onChange={() => setChanged(true)} onSubmit={event => {
          event.preventDefault();
          if (!pending) setReview(new FormData(event.currentTarget));
        }}>
          <h2>Upload document</h2>
          <fieldset disabled={pending} className="contents">
            <div className="tl-split">
              <label className="tl-field">Document type
                <select ref={select} id="documentType" name="documentType" value={type.name} required onChange={e => {
                  setChoice(e.target.value);
                  setFileName("");
                }}>
                  {uploadableTypes.map(item => <option key={item.id}>{item.name}</option>)}
                </select>
              </label>
              <label className="tl-field"><span>Expiry date {!type.requiresExpiry && <small>(optional)</small>}</span>
                <input key={type.id} type="date" name="expiresAt" id="expiresAt" required={type.requiresExpiry} />
              </label>
            </div>
            <label className="wp-drop">
              <WorkplaceIcon name="cloud" />
              <b>{fileName || "Choose a file or drop it here"}</b>
              <small>PDF, JPG, PNG, DOC or DOCX · Up to 10 MB</small>
              <input key={type.id} id="file" name="file" type="file" required accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
                onChange={e => {
                  const file = e.target.files?.[0];
                  setFileName(file?.name ?? "");
                  e.target.setCustomValidity(!file ? "" : !file.size ? "The file is empty." :
                    file.size > 10 * 1024 * 1024 ? "Choose a file up to 10 MB." :
                    !/\.(pdf|png|jpe?g|docx?)$/i.test(file.name) ? "Choose a supported file type." : "");
                }} />
            </label>
            <button className="tl-primary self-end max-[791px]:w-full" type="submit">
              <WorkplaceIcon name="upload" />{pending ? "Uploading…" : "Upload document"}
            </button>
          </fieldset>
        </form>
      )}
      {total > 0 && <section className={`tl-card wp-progress ${type ? "" : "tl-wide"}`}>
        <div className="tl-head"><h2>Required documents</h2><span className="wp-icon"><WorkplaceIcon name="shield" /></span></div>
        <p className="text-base font-medium"><span className="text-4xl font-semibold tracking-tight">{total - missing}</span> of {total} up to date</p>
        <div className="mb-2 flex gap-1" aria-hidden>
          {Array.from({ length: total }, (_, i) => <span key={i} className={`h-2 flex-1 rounded ${i < total - missing ? "bg-[#51855a]" : "bg-[#cfddce]"}`} />)}
        </div>
        {uploadableTypes.map(item => (
          <button key={item.id} className="wp-task" disabled={pending} onClick={() => {
            if (item.id !== type?.id) setFileName("");
            setChoice(item.name);
            select.current?.focus();
            select.current?.scrollIntoView({ block: "center" });
          }}>
            <span className="wp-icon"><FileText /></span>
            <span><b>{item.name}</b><small>{item.status === "expired" ? "Expired" : "Missing"} · Upload required</small></span>
            <ChevronRight />
          </button>
        ))}
        {expiringDocs.map(doc => (
          <a key={doc.id} href="#library" className="wp-task" onClick={() => { setQuery(doc.documentType); setFilter("expiring"); }}>
            <span className="wp-icon"><Clock /></span>
            <span><b>{doc.documentType}</b><small>Expires {workplaceDate(doc.expiresAt)}</small></span>
            <ChevronRight />
          </a>
        ))}
        {expiring > expiringDocs.length && <p>{expiring} expiring soon. Contact HR to renew.</p>}
      </section>}
      <section className="tl-card tl-wide tl-history wp-docs scroll-mt-24" id="library" tabIndex={-1}>
        <div className="tl-head flex-wrap">
          <h2>My documents</h2>
          <div className="tl-actions min-w-0 max-[791px]:w-full">
            <WorkplaceSearch query={query} change={setQuery} label="Search files" />
            <HistoryFilter values={documents.flatMap(doc => doc.complianceStatus ?? [])} value={filter} onChange={setFilter} />
          </div>
        </div>
        <div className="tl-labels"><span>Document</span><span>File name</span><span>Expiry date</span><span>Status</span></div>
        {visible.map(doc => (
          <a key={doc.id} className="tl-record" href={`/api/files/${doc.fileId}/download`} download>
            <span><b className="tl-row"><FileText />{doc.documentType}</b>
              <small className="tl-phone">{doc.fileName}{doc.expiresAt && ` · ${workplaceDate(doc.expiresAt)}`}</small>
            </span>
            <span className="tl-desktop">{doc.fileName}</span>
            <span className="tl-desktop">{workplaceDate(doc.expiresAt)}</span>
            <span>{doc.complianceStatus ? <span className={`tl-status capitalize ${doc.complianceStatus === "valid" ? "good" : doc.complianceStatus === "expiring" ? "waiting" : "bad"}`}>{doc.complianceStatus}</span> : "—"}</span>
            <span className="tl-link justify-self-end"><WorkplaceIcon name="download" /><span className="max-[791px]:sr-only">Download</span></span>
          </a>
        ))}
        {!visible.length && <p className="tl-empty">{documents.length ? "No matching documents." : "Files shared by HR will appear here."}</p>}
      </section>
      {review && <TimeDialog title="Review document" close={() => setReview(null)}>
        <p>{String(review.get("documentType"))} · {fileName}</p>
        {review.get("expiresAt") && <p>Expires {workplaceDate(String(review.get("expiresAt")))}</p>}
        <div className="tl-actions">
          <button className="tl-outline" onClick={() => setReview(null)}>Edit</button>
          <button className="tl-primary" disabled={pending} onClick={() => {
            setChanged(false);
            startTransition(() => action(review));
            setReview(null);
          }}>Confirm upload</button>
        </div>
      </TimeDialog>}
    </div>
  );
}
