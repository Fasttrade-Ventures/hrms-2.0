# Implementation plan: let employees renew expiring documents

**Bug:** "Employment contract" is listed under Required documents but missing from the Upload document dropdown.
**Status:** Implemented with option A (replace, with a warning).
**Branch:** `fix/renew-expiring-documents`, cut from the latest `origin/main`.

## Root cause

The contract in the screenshot expires on 31 Dec 2026, the day the screenshot was taken. The system treats a document as expired only from the day *after* its expiry date, so the contract is `expiring`, not `expired`.

Two separate checks then block the upload:

1. **The dropdown.** `getMyDocumentComplianceSummary()` in `apps/web/src/lib/employee/documents.ts` puts only `missing` and `expired` types in `uploadableTypes`. The Required documents card lists those types and also adds expiring documents from a second source, so the two lists disagree. `uploadMyDocumentAction` checks against the same `uploadableTypes`.
2. **The save.** `employeeDocumentUploadDecision()` in `apps/web/src/lib/hr/document-compliance.ts` returns `deny` for anything that is not `expired`. Fixing only the dropdown would let the employee choose the contract, then fail with "This employee already has a Employment contract document. Delete the existing one before uploading again."

This affects every document type that has an expiry date, not only contracts.

The same save check causes a related bug. If a type requires an expiry date but the stored document has none, the type shows as Missing and appears in the dropdown, but the upload is denied. Step 1 fixes both.

## Decision

Each employee can have only one document per type (unique index `idx_employee_documents_unique_type_per_employee`). Uploading a renewal therefore replaces the old record, and the current code permanently deletes the old file.

- **A. Replace, with a warning (chosen).** Works as expired documents do today. The confirm dialog tells the employee that the current file will be permanently replaced. No migration.
- **B. Keep old versions.** HR can still open the old contract after a renewal. This needs a migration, a history view, and changes to the code that reads compliance status. It would be a separate, larger piece of work.

## Changes

### 1. Allow a replacement unless the current document is valid

`apps/web/src/lib/hr/document-compliance.ts`

In `employeeDocumentUploadDecision`, replace the last two lines with:

```ts
return status === "valid" ? "deny" : "replace";
```

HR and branch admin uploads share this function, so they can also replace an expiring document without deleting it first. Valid documents stay protected.

### 2. Return expiring types as uploadable

`apps/web/src/lib/employee/documents.ts`

- Widen the `uploadableTypes` status to `"missing" | "expired" | "expiring"` and add `expiresAt: string | null`.
- Push expiring types into `uploadableTypes`. Keep the `missing` and `expiring` counts as they are, so "3 of 7 up to date" does not change.
- Put missing and expired types before expiring ones. This keeps the current card order and avoids preselecting a renewal when something is missing.

### 3. Validate the renewal on the server

`apps/web/src/app/(employee)/employee/documents/actions.ts`

- Look up the matching type once, using `documentTypesMatch`, and use it for both existing checks.
- If the type has a current `expiresAt`, reject a new date that is the same or earlier: "The new expiry date must be after 31 Dec 2026." Without this, re-entering the old date (as in the screenshot) would report success while the contract stays on the list.
- Change the "not allowed" message to: "This document is still valid, so it can't be replaced yet."
- Run these checks before the file is stored, as today, so a rejected upload leaves no orphaned file.
- Add `revalidatePath("/employee/dashboard")`.

### 4. Keep the document in its folder

`apps/web/src/lib/hr/documents.ts`, `saveEmployeeDocument`

The employee form sends no folder, so a replacement currently sets `folder_id` to null. That would move a contract out of the folder HR filed it in and could change who can see it.

- On replace, update `folder_id` only when `input.folderId !== undefined`.
- In the employee action, pass `parsed.data.folderId ?? undefined`. HR uploads still pass `null` for "no folder" and behave as before.

### 5. Build the dropdown and the card from one list

`apps/web/src/components/employee/employee-documents-view.tsx`

- Render every Required documents row from `uploadableTypes`, the same array as the dropdown. This guarantees the third acceptance criterion.
- Remove the separate `expiringDocs` rows and the "Contact HR to renew" line, which is no longer true.
- Expiring rows read "Renew by 31 Dec 2026", with an amber background and a clock icon at every width. Missing and expired rows keep their current text.
- Clicking an expiring row selects it in the dropdown, as missing rows do. It currently jumps to the document library.
- Set `min` on the expiry date input to the day after the current expiry.
- When the selected type has a current file, add to the confirm dialog: "This permanently replaces your current file."

Existing styles and components are reused. No new visual elements.

### 6. Keep the dashboard banner correct

`apps/web/src/app/(employee)/employee/dashboard/page.tsx`

The banner reads "4 required documents missing" and then names everything in `uploadableTypes`. Filter out `expiring` there, or it would name the contract as missing.

No migration is needed for option A.

## Tests

Write these first and confirm they fail for the expected reason.

`tests/integration/documents-compliance.test.ts`, upload decision:

- expiring returns `replace`, including when the expiry date is today
- expired returns `replace`
- expiry required but not stored returns `replace`
- valid still returns `deny` (existing test)

New `tests/unit/employee-document-renewal.test.ts`, with the Supabase client mocked as in `document-notifications.test.ts`:

- the summary includes an expiring contract with its date, after missing types, and leaves the `missing` count unchanged
- the action accepts a renewal with a later date and returns a success message
- the action rejects the same or an earlier date, and a valid document, without storing a file
- replacing a document keeps its folder when none is sent
- the rendered view has a dropdown option for every Required documents row

Then run `pnpm test`, `pnpm typecheck` and `pnpm lint`.

## Manual check

Use a test employee whose contract expires within its warning period.

1. Open `/employee/documents`. Every row in Required documents has a matching dropdown option.
2. Click the Employment contract row. The dropdown selects it.
3. Enter the current expiry date. The form blocks it.
4. Upload a file with a date one year later. The confirm dialog shows the replacement warning.
5. Confirm. "Document replaced." appears, the contract leaves Required documents, and My documents shows it as Valid with the new date.
6. As HR, check that the contract is Valid in `/hr/documents/compliance` and still in its folder.
7. Repeat steps 1 to 5 at phone width.

## Acceptance criteria

| Criterion | Covered by |
| --- | --- |
| Employment contract is available in the dropdown | Steps 2 and 5 |
| Upload is saved and the item leaves the required list | Steps 1 and 3 |
| Every required item has a dropdown option | Step 5, render test |
| Confirmation shown and status updated | Existing success message, step 3 |

A renewal whose new date is still inside the warning period (30 days for contracts by default) is saved but stays on the list with its new date, because it really is expiring soon.

## Out of scope

- Keeping previous versions of a document (option B).
- HR approval of employee uploads. They take effect immediately, as today.
- Changing when a document counts as expired. The date is compared in UTC, so the status changes at 08:00 Malaysia time. After this fix the employee can upload on either side of that moment.

## Added during implementation

Stored files used the path `org/<id>/<category>/<file name>`, so a renewal with the same file name as the current document overwrote it and then failed on the unique path. The same happened between employees. `buildTenantObjectKey()` in `packages/platform/src/storage/r2.ts` now adds a random folder to each new path. Existing files keep their stored path.
