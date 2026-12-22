import { z } from "zod";

export const letterTemplateTypeSchema = z.enum(["offer", "employment_agreement", "general"]);

export const letterTemplateBodySchema = z.string().trim().min(10, "Body must be at least 10 characters.").max(50000);

export const createLetterTemplateSchema = z.object({
  name: z.string().trim().min(1).max(200),
  type: letterTemplateTypeSchema,
  body: letterTemplateBodySchema,
  isActive: z.boolean().default(true),
  /** Per-template letterhead override. `undefined` = unchanged, `null` = clear (use org default). */
  letterheadFileId: z.string().uuid().nullable().optional(),
});

export const updateLetterTemplateSchema = createLetterTemplateSchema.extend({
  templateId: z.string().uuid(),
});

export const previewLetterTemplateSchema = z.object({
  body: letterTemplateBodySchema,
});

export const sendLetterForSignatureSchema = z.object({
  templateId: z.string().uuid("Choose a letter template."),
  employeeId: z.string().uuid("Choose an employee."),
  details: z.string().trim().max(2000, "Details must be 2000 characters or fewer.").default(""),
});

export const signLetterSchema = z.object({
  signerName: z
    .string()
    .trim()
    .min(2, "Type your full name to sign.")
    .max(120, "Name must be 120 characters or fewer."),
  consent: z.literal(true, {
    errorMap: () => ({ message: "Tick the box to confirm you have read the letter and agree to sign it." }),
  }),
});

export type LetterTemplateType = z.infer<typeof letterTemplateTypeSchema>;
export type CreateLetterTemplateInput = z.infer<typeof createLetterTemplateSchema>;
export type UpdateLetterTemplateInput = z.infer<typeof updateLetterTemplateSchema>;
export type SendLetterForSignatureInput = z.infer<typeof sendLetterForSignatureSchema>;
export type SignLetterInput = z.infer<typeof signLetterSchema>;
