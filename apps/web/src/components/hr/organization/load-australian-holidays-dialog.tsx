"use client";

import { SUPPORTED_AU_HOLIDAY_YEARS, isSupportedAustralianHolidayYear } from "@hrms/domain";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import { loadAustralianHolidays } from "@/app/(hr)/hr/organization/actions";
import { HrField, HrSelect } from "@/components/hr/organization/org-ui";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { BranchImportOption } from "@/lib/hr/organization";

export function LoadAustralianHolidaysDialog({
  branches,
  defaultYear,
  open,
  onClose,
}: {
  branches: BranchImportOption[];
  defaultYear: number;
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const branchesWithState = branches.filter((branch) => Boolean(branch.state?.trim()));
  const defaultBranchId =
    branchesWithState.length > 1
      ? "all"
      : (branchesWithState[0]?.id ?? branches[0]?.id ?? "");
  const resolvedDefaultYear = isSupportedAustralianHolidayYear(defaultYear)
    ? defaultYear
    : SUPPORTED_AU_HOLIDAY_YEARS[SUPPORTED_AU_HOLIDAY_YEARS.length - 1];

  const [branchId, setBranchId] = useState(defaultBranchId);
  const [year, setYear] = useState(String(resolvedDefaultYear));
  const [error, setError] = useState<string>();
  const [success, setSuccess] = useState<string>();

  useEffect(() => {
    if (open) {
      setYear(String(resolvedDefaultYear));
    }
  }, [open, resolvedDefaultYear]);

  const isAllBranches = branchId === "all";
  const selectedBranch = isAllBranches
    ? undefined
    : branches.find((branch) => branch.id === branchId);
  const canLoad = isAllBranches
    ? branchesWithState.length > 0
    : Boolean(branchId && selectedBranch?.state);

  function handleClose() {
    if (pending) return;
    setError(undefined);
    setSuccess(undefined);
    onClose();
  }

  function handleLoad() {
    setError(undefined);
    setSuccess(undefined);

    startTransition(async () => {
      const result = await loadAustralianHolidays({ branchId, year: Number(year) });
      if (result.error) {
        setError(result.error);
        return;
      }
      setSuccess(result.success ?? `Loaded ${result.imported} holidays.`);
      router.refresh();
    });
  }

  return (
    <Dialog onOpenChange={(isOpen) => !isOpen && handleClose()} open={open}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Load state holidays</DialogTitle>
          <DialogDescription>
            Adds the national public holidays and the holidays for the branch state or territory for{" "}
            {year}. Running it again skips holidays already stored, and holidays you edited or
            deleted are left as they are.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <HrField id="auHolidayBranchId" label="Branch">
            <HrSelect
              id="auHolidayBranchId"
              name="auHolidayBranchId"
              onChange={(event) => setBranchId(event.target.value)}
              value={branchId}
            >
              <option disabled value="">
                Select branch
              </option>
              {branchesWithState.length > 0 ? (
                <option value="all">
                  All branches with state set ({branchesWithState.length})
                </option>
              ) : null}
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                  {branch.state ? ` (${branch.state})` : " (state not set)"}
                </option>
              ))}
            </HrSelect>
          </HrField>

          <HrField id="auHolidayYear" label="Year">
            <HrSelect
              id="auHolidayYear"
              name="auHolidayYear"
              onChange={(event) => setYear(event.target.value)}
              value={year}
            >
              {SUPPORTED_AU_HOLIDAY_YEARS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </HrSelect>
          </HrField>

          {selectedBranch && !selectedBranch.state ? (
            <p className="text-sm text-destructive">Set the branch state first.</p>
          ) : null}
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          {success ? <p className="text-sm text-primary">{success}</p> : null}
        </div>

        <DialogFooter>
          <Button disabled={pending} onClick={handleClose} type="button" variant="outline">
            {success ? "Close" : "Cancel"}
          </Button>
          <Button disabled={pending || !canLoad} onClick={handleLoad} type="button">
            {pending ? "Loading…" : "Load state holidays"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
