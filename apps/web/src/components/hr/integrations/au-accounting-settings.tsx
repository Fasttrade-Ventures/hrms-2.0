"use client";

import { useActionState, useState } from "react";

import {
  connectMyobAction,
  connectXeroAction,
  saveMyobSettingsAction,
  saveXeroSettingsAction,
  type AuAccountingActionState,
} from "@/app/(hr)/hr/integrations/au-accounting/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { MyobSettingsView, XeroSettingsView } from "@/lib/integrations/au-payroll/connections";

const initialState: AuAccountingActionState = {};

function Feedback({ state }: { state: AuAccountingActionState }) {
  if (state.error) return <p className="text-sm text-destructive">{state.error}</p>;
  if (state.success) return <p className="text-sm text-emerald-600">{state.success}</p>;
  return null;
}

export function AuAccountingSettings({
  xero,
  myob,
  notice,
}: {
  xero: XeroSettingsView;
  myob: MyobSettingsView;
  notice?: { tone: "success" | "error"; text: string };
}) {
  const [xeroSaveState, xeroSaveAction, xeroSavePending] = useActionState(saveXeroSettingsAction, initialState);
  const [myobSaveState, myobSaveAction, myobSavePending] = useActionState(saveMyobSettingsAction, initialState);
  const [xeroAutoSync, setXeroAutoSync] = useState(xero.autoSyncOnLock);
  const [myobAutoSync, setMyobAutoSync] = useState(myob.autoSyncOnLock);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-semibold text-[var(--foreground-primary)]">Australian payroll</h2>
        <p className="mt-1 text-sm text-[var(--foreground-secondary)]">
          Push a locked pay run to Xero Payroll AU or MYOB AccountRight. The hours CSV stays available
          when a connection is off, and when a push fails.
        </p>
      </div>
      {notice ? (
        <p className={notice.tone === "error" ? "text-sm text-destructive" : "text-sm text-emerald-600"}>
          {notice.text}
        </p>
      ) : null}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card size="sm">
          <CardHeader>
            <CardTitle>Xero Payroll AU</CardTitle>
            <CardDescription>
              {xero.connected ? "Connected" : "Not connected"}. Save the payroll calendar, then connect.
              Hirix sends the Hirix employee id as the Xero employee id.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form action={xeroSaveAction} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="xero-payroll-calendar">Payroll calendar id</Label>
                <Input
                  defaultValue={xero.payrollCalendarId}
                  id="xero-payroll-calendar"
                  name="payrollCalendarId"
                  placeholder="Payroll calendar id"
                />
              </div>
              <input name="autoSyncOnLock" type="hidden" value={String(xeroAutoSync)} />
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={xeroAutoSync}
                  onCheckedChange={(checked) => setXeroAutoSync(checked === true)}
                />
                <span>Push when a pay run locks</span>
              </label>
              <Feedback state={xeroSaveState} />
              <Button disabled={xeroSavePending} type="submit">
                {xeroSavePending ? "Saving…" : "Save Xero settings"}
              </Button>
            </form>
            <form action={connectXeroAction}>
              <Button type="submit" variant="outline">
                Connect
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card size="sm">
          <CardHeader>
            <CardTitle>MYOB AccountRight</CardTitle>
            <CardDescription>
              {myob.connected ? "Connected" : "Not connected"}. Other MYOB products keep the hours CSV.
              Hirix does not ask for a company file password.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form action={myobSaveAction} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="myob-company-file">Company file id</Label>
                <Input
                  defaultValue={myob.companyFileId}
                  id="myob-company-file"
                  name="companyFileId"
                  placeholder="Company file id"
                />
              </div>
              <input name="autoSyncOnLock" type="hidden" value={String(myobAutoSync)} />
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={myobAutoSync}
                  onCheckedChange={(checked) => setMyobAutoSync(checked === true)}
                />
                <span>Push when a pay run locks</span>
              </label>
              <Feedback state={myobSaveState} />
              <Button disabled={myobSavePending} type="submit">
                {myobSavePending ? "Saving…" : "Save MYOB settings"}
              </Button>
            </form>
            <form action={connectMyobAction}>
              <Button type="submit" variant="outline">
                Connect
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
