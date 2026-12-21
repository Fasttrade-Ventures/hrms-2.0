import { notFound } from "next/navigation";

import { EmployeeAssetDetail } from "@/components/employee/assets/employee-asset-detail";

import { getMyAssetDetail } from "@/lib/assets/queries";
import { requireModule } from "@/lib/entitlements";

export default async function EmployeeAssetDetailPage({
  params,
}: {
  params: Promise<{ assetId: string }>;
}) {
  await requireModule("assets");
  const { assetId } = await params;
  const asset = await getMyAssetDetail(assetId);
  if (!asset) notFound();

  return <EmployeeAssetDetail asset={asset} />;
}
