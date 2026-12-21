import { DetailCard, DetailPage, Fact } from "@/components/employee/detail";
import { AppraisalReview } from "@/components/employee/detail-review";
import { workplaceDate } from "@/components/employee/workplace";
import { FileText } from "@/components/portal/product-icons";
import { notFound } from "next/navigation";

import { submitSelfAppraisalAction } from "@/app/(employee)/employee/performance/actions";
import { CriteriaQuestionsFields } from "@/components/performance/criteria-questions";
import { GoalList } from "@/components/performance/goal-list";
import { KpiScoreList } from "@/components/performance/kpi-score-list";
import { Label } from "@/components/ui/label";
import { RichText } from "@/components/ui/rich-text";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import { getMyAppraisal } from "@/lib/employee/performance";
import { requireModule } from "@/lib/entitlements";
import { criteriaFieldName, getTemplateSectionsForForm } from "@/lib/performance/criteria";
import { listAppraisalKpis } from "@/lib/performance/kpi-service";
import { appraisalStatusLabel } from "@/lib/performance/types";

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ appraisalId: string }>;
  searchParams: Promise<{ submitted?: string }>;
}) {
  await requireModule("performance");
  const { appraisalId } = await params;
  const query = await searchParams;
  const appraisal = await getMyAppraisal(appraisalId);
  const kpis = appraisal
    ? await listAppraisalKpis(appraisalId).catch(() => ({ rows: [], rating: null }))
    : null;
  const templateSections = appraisal
    ? await getTemplateSectionsForForm(appraisal.templateId).catch(() => [])
    : [];

  if (!appraisal) notFound();

  const canEdit = appraisal.status === "draft" && !appraisal.cycleClosed;
  const hasCriteria = templateSections.some((s) => s.questions.length > 0);
  const hasKpis = Boolean(kpis?.rows.length);

  return (
    <DetailPage
      title={appraisal.cycleName}
      back={["Back to Performance", "/employee/performance"]}
      subtitle={`Self-appraisal · ${appraisal.cycleClosed ? "Cycle closed" : `Due ${workplaceDate(appraisal.dueDate)}`}`}
      action={
        <span
          className={`tl-status ${appraisal.status === "approved" ? "good" : appraisal.status === "rejected" ? "bad" : "waiting"}`}
        >
          {appraisalStatusLabel(appraisal.status)}
        </span>
      }
    >
      {query.submitted === "1" && appraisal.status === "pending" && (
        <div className="tl-calc tl-wide" role="status">
          Self-appraisal submitted. Your manager will review it next.
        </div>
      )}
      <div className="tl-rail">
        <DetailCard title="Your review" icon={<FileText />}>
          {canEdit ? (
            <AppraisalReview
              action={submitSelfAppraisalAction.bind(null, appraisalId)}
              initial={appraisal.selfRating}
              questions={templateSections.flatMap((section) =>
                section.questions.map((question) => ({
                  label: question.title,
                  name: criteriaFieldName(question.id, question.questionType),
                  comment:
                    question.questionType === "yes_no"
                      ? criteriaFieldName(question.id, "comment")
                      : undefined,
                })),
              )}
              criteria={
                hasCriteria ? (
                  <CriteriaQuestionsFields
                    mode="employee_edit"
                    responses={appraisal.criteriaResponses ?? []}
                    sections={templateSections}
                  />
                ) : null
              }
            >
              <div className="space-y-2">
                <Label>Additional comments (optional)</Label>
                <RichTextEditor
                  defaultValue={appraisal.selfComments ?? ""}
                  name="selfComments"
                  placeholder="Anything else you want your manager to know."
                />
              </div>
            </AppraisalReview>
          ) : (
            <div className="space-y-6">
              {hasCriteria ? (
                <CriteriaQuestionsFields
                  mode="employee_view"
                  responses={appraisal.criteriaResponses ?? []}
                  sections={templateSections}
                />
              ) : null}
              <div className="space-y-3 text-sm">
                <div className="rounded-[var(--radius-md)] bg-[var(--surface-muted)] px-3 py-2.5">
                  <p className="text-xs text-[var(--foreground-muted)]">Overall self rating</p>
                  <p className="mt-1 font-medium text-[var(--foreground-primary)]">
                    {appraisal.selfRating != null ? `${appraisal.selfRating}/5` : "Not submitted"}
                  </p>
                </div>
                <div className="rounded-[var(--radius-md)] bg-[var(--surface-muted)] px-3 py-2.5">
                  <p className="text-xs text-[var(--foreground-muted)]">Comments</p>
                  <div className="mt-1">
                    <RichText empty="No comments provided." value={appraisal.selfComments} />
                  </div>
                </div>
              </div>
            </div>
          )}
        </DetailCard>
        {hasKpis && kpis ? (
          <KpiScoreList
            appraisalId={appraisalId}
            rating={kpis.rating}
            rows={kpis.rows}
            side="employee"
          />
        ) : null}
      </div>
      <div className="tl-rail">
        <GoalList
          showProgress
          canAdd={canEdit}
          canComment={false}
          cycleId={appraisal.cycleId}
          employeeId={appraisal.employeeId}
        />
        <DetailCard title="Manager review">
          {appraisal.status === "draft" ? (
            <p className="ed-copy">
              Feedback and ratings will appear once your manager finishes the review.
            </p>
          ) : (
            <>
              {appraisal.managerRating != null ? (
                <div className="space-y-3 text-sm">
                  <div className="rounded-[var(--radius-md)] bg-[var(--surface-muted)] px-3 py-2.5">
                    <p className="text-xs text-[var(--foreground-muted)]">Manager rating</p>
                    <p className="mt-1 font-medium text-[var(--foreground-primary)]">
                      {appraisal.managerRating}/5
                    </p>
                  </div>
                  <div className="rounded-[var(--radius-md)] bg-[var(--surface-muted)] px-3 py-2.5">
                    <p className="text-xs text-[var(--foreground-muted)]">Comments</p>
                    <div className="mt-1">
                      <RichText empty="No manager comments." value={appraisal.managerComments} />
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-[var(--foreground-muted)]">Pending manager review.</p>
              )}
            </>
          )}
        </DetailCard>
        <DetailCard title="Review cycle">
          <Fact label="Starts">{workplaceDate(appraisal.periodStart)}</Fact>
          <Fact label="Ends">{workplaceDate(appraisal.periodEnd)}</Fact>
          <Fact label="Due date">{workplaceDate(appraisal.dueDate)}</Fact>
        </DetailCard>
      </div>
    </DetailPage>
  );
}
