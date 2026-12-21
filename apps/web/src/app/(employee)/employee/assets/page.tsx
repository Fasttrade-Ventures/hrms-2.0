import { EmployeeAssets } from "@/components/employee/employee-assets";
import { listMyAssets } from "@/lib/assets/queries";
import { requireModule } from "@/lib/entitlements";

export default async function EmployeeAssetsPage() {
  await requireModule("assets");
  const assets = await listMyAssets();
  return <EmployeeAssets assets={assets} />;
}
