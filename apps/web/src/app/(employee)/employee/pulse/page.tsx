import { EmployeePulseClient } from "@/components/employee/pulse/employee-pulse-client";
import { requireModule } from "@/lib/entitlements";
import { listOpenPulseSurveysForEmployee } from "@/lib/hr/pulse-survey-runs";
export default async function Page() {
  await requireModule("performance");
  const surveys = await listOpenPulseSurveysForEmployee();
  return (
    <div className="time-leave workplace">
      <div className="tl-intro">
        <div>
          <h1>Pulse</h1>
          <p>Share feedback while a survey is open.</p>
        </div>
      </div>
      <EmployeePulseClient surveys={surveys} />
    </div>
  );
}
