import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { CareersBoard } from "@/components/careers/careers-board";
import { loadPublicCareerBoard } from "@/lib/recruitment/public-jobs";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Careers · Hirix HR",
};

export default async function Page({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  const board = await loadPublicCareerBoard(orgSlug);
  if (!board) notFound();

  return (
    <CareersBoard
      jobs={board.jobs}
      organizationName={board.organizationName}
      orgSlug={board.orgSlug}
    />
  );
}
