import { z } from "zod";

export const recruitmentStageSchema = z.enum([
  "applied",
  "screening",
  "interview",
  "assessment",
  "offer",
  "hired",
  "rejected",
  "withdrawn",
]);

const optionalSalary = z.preprocess(
  (value) => (value === "" || value === null || value === undefined ? null : value),
  z.coerce
    .number()
    .min(0, "Salary cannot be negative.")
    .max(99_999_999.99, "Salary is too large.")
    .nullable(),
);

function refineSalaryRange(
  value: { salaryMin: number | null; salaryMax: number | null },
  ctx: z.RefinementCtx,
) {
  if (value.salaryMin != null && value.salaryMax != null && value.salaryMax < value.salaryMin) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Salary maximum must be at least the salary minimum.",
      path: ["salaryMax"],
    });
  }
}

const requisitionObject = z.object({
  title: z.string().min(1).max(200),
  description: z.string().max(5000).optional(),
  headcount: z.coerce.number().int().min(1).max(99).default(1),
  departmentId: z.string().uuid().optional().nullable(),
  branchId: z.string().uuid().optional().nullable(),
  employmentType: z.enum(["full_time", "part_time", "contract", "intern"]).optional().nullable(),
  published: z.preprocess(
    (value) => value === true || value === "true" || value === "on" || value === "1",
    z.boolean(),
  ),
  salaryMin: optionalSalary,
  salaryMax: optionalSalary,
});

export const createRequisitionSchema = requisitionObject.superRefine(refineSalaryRange);

export const publicJobApplicationSchema = z.object({
  orgSlug: z.string().trim().min(1).max(80),
  requisitionId: z.string().uuid(),
  fullName: z.string().trim().min(1, "Full name is required.").max(200),
  email: z.string().trim().email("Enter a valid email address.").max(200),
  phone: z
    .string()
    .trim()
    .max(50)
    .nullable()
    .transform((value) => (value ? value : null)),
});

export const updateRequisitionSchema = requisitionObject
  .extend({
    requisitionId: z.string().uuid(),
  })
  .superRefine(refineSalaryRange);

export const requisitionStatusSchema = z.enum(["open", "on_hold", "closed"]);

export const setRequisitionStatusSchema = z.object({
  requisitionId: z.string().uuid(),
  status: requisitionStatusSchema,
});

export const addCandidateSchema = z.object({
  requisitionId: z.string().uuid(),
  fullName: z.string().min(1).max(200),
  email: z.string().email(),
  phone: z.string().max(50).optional().nullable(),
  source: z.string().max(100).optional().nullable(),
});

export const moveStageSchema = z.object({
  applicationId: z.string().uuid(),
  toStage: recruitmentStageSchema,
  notes: z.string().max(2000).optional(),
});

export const createOfferSchema = z.object({
  applicationId: z.string().uuid(),
  jobTitle: z.string().min(1).max(200),
  basicSalary: z.coerce.number().min(0),
  startDate: z.string().date(),
  templateId: z.string().uuid("Choose an offer template."),
  /** Per-offer letter body (HTML or plain). Snapshotted from the template; recruiter may edit. */
  letterBody: z.string().trim().min(10, "Letter body must be at least 10 characters.").max(50000),
});

export const updateDraftOfferSchema = createOfferSchema.extend({
  offerId: z.string().uuid(),
});

export const updateAgreementBodySchema = z.object({
  offerId: z.string().uuid(),
  applicationId: z.string().uuid(),
  agreementBody: z.string().trim().min(10, "Agreement body must be at least 10 characters.").max(50000),
});

export const sendAgreementSchema = z.object({
  offerId: z.string().uuid(),
  applicationId: z.string().uuid(),
});

export const offerLifecycleStatusSchema = z.enum(["sent", "declined", "withdrawn"]);

export const setOfferStatusSchema = z.object({
  offerId: z.string().uuid(),
  status: offerLifecycleStatusSchema,
});

export type CreateRequisitionInput = z.infer<typeof createRequisitionSchema>;
export type PublicJobApplicationInput = z.infer<typeof publicJobApplicationSchema>;
export type UpdateRequisitionInput = z.infer<typeof updateRequisitionSchema>;
export type SetRequisitionStatusInput = z.infer<typeof setRequisitionStatusSchema>;
export type AddCandidateInput = z.infer<typeof addCandidateSchema>;
export type MoveStageInput = z.infer<typeof moveStageSchema>;
export type CreateOfferInput = z.infer<typeof createOfferSchema>;
export type UpdateDraftOfferInput = z.infer<typeof updateDraftOfferSchema>;
export type UpdateAgreementBodyInput = z.infer<typeof updateAgreementBodySchema>;
export type SendAgreementInput = z.infer<typeof sendAgreementSchema>;
export type SetOfferStatusInput = z.infer<typeof setOfferStatusSchema>;
