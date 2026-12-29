import { z } from "zod";

export const HOLIDAY_YEAR_WINDOW = 2;

export const MALAYSIAN_STATE_VALUES = [
  "Johor",
  "Kedah",
  "Kelantan",
  "Melaka",
  "Negeri Sembilan",
  "Pahang",
  "Perak",
  "Perlis",
  "Pulau Pinang",
  "Sabah",
  "Sarawak",
  "Selangor",
  "Terengganu",
  "Wilayah Persekutuan Kuala Lumpur",
  "Wilayah Persekutuan Labuan",
  "Wilayah Persekutuan Putrajaya",
] as const;

export const AUSTRALIAN_STATE_VALUES = ["NSW", "VIC", "QLD", "SA", "WA", "TAS", "NT", "ACT"] as const;

export const organizationCountrySchema = z.enum(["MY", "AU"]);
export type OrganizationCountryValue = z.infer<typeof organizationCountrySchema>;

/** Hours in a standard working day by country. Leave is still stored in days. */
export const STANDARD_DAY_HOURS: Record<OrganizationCountryValue, number> = {
  MY: 8,
  AU: 7.6,
};

export const ORGANIZATION_CURRENCY: Record<OrganizationCountryValue, "MYR" | "AUD"> = {
  MY: "MYR",
  AU: "AUD",
};

/** Whether `state` is a valid state or territory for the organization country. */
export function isStateValidForCountry(
  country: OrganizationCountryValue,
  state: string | null | undefined,
): boolean {
  if (!state) return true;
  const allowed: readonly string[] =
    country === "AU" ? AUSTRALIAN_STATE_VALUES : MALAYSIAN_STATE_VALUES;
  return allowed.includes(state);
}

const branchStateSchema = z
  .string()
  .trim()
  .max(100)
  .optional()
  .transform((value) => (value ? value : null));

/** ABN is exactly 11 digits. Spaces are ignored. */
export const abnSchema = z
  .string()
  .transform((value) => value.replace(/\s+/g, ""))
  .refine((value) => /^\d{11}$/.test(value), { message: "ABN must be exactly 11 digits." });

export const organizationCompanySettingsSchema = z
  .object({
    country: organizationCountrySchema,
    abn: z.string().optional().default(""),
    state: branchStateSchema,
  })
  .superRefine((value, ctx) => {
    if (value.country === "AU") {
      if (!abnSchema.safeParse(value.abn).success) {
        ctx.addIssue({ code: "custom", path: ["abn"], message: "ABN must be exactly 11 digits." });
      }
      if (!value.state) {
        ctx.addIssue({
          code: "custom",
          path: ["state"],
          message: "Choose an Australian state or territory.",
        });
      }
    }
    if (!isStateValidForCountry(value.country, value.state)) {
      ctx.addIssue({
        code: "custom",
        path: ["state"],
        message:
          value.country === "AU"
            ? "State must be an Australian state or territory."
            : "State must be a Malaysian state.",
      });
    }
  })
  .transform((value) => ({
    country: value.country,
    currency: ORGANIZATION_CURRENCY[value.country],
    abn: value.country === "AU" ? value.abn.replace(/\s+/g, "") : null,
    state: value.state,
    standardDayHours: STANDARD_DAY_HOURS[value.country],
  }));

function isHolidayYearAllowed(year: number) {
  const currentYear = new Date().getFullYear();
  return year >= currentYear - HOLIDAY_YEAR_WINDOW && year <= currentYear + HOLIDAY_YEAR_WINDOW;
}

const holidayDateSchema = z
  .string()
  .date()
  .refine((date) => isHolidayYearAllowed(Number(date.slice(0, 4))), {
    message: `Holiday date must be within the current year ±${HOLIDAY_YEAR_WINDOW} years.`,
  });

export const weekendModeSchema = z.enum(["sat_sun", "fri_sat", "sun_only"]);

export const epfWageRoundingSchema = z.enum(["none", "ceil_rm50"]);

const createBranchObjectSchema = z.object({
  name: z.string().min(1).max(200),
  /** Organization country. Decides which state list is accepted. Defaults to Malaysia. */
  country: organizationCountrySchema.default("MY"),
  address: z
    .string()
    .max(300)
    .optional()
    .transform((value) => (value?.trim() ? value.trim() : null)),
  state: branchStateSchema,
  weekendMode: weekendModeSchema.default("sat_sun"),
  payrollCutoffDay: z.coerce.number().int().min(1).max(28).default(6),
  hrdfEnabled: z.coerce.boolean().default(false),
  hrdfRegistrationNumber: z
    .string()
    .max(50)
    .optional()
    .transform((value) => (value?.trim() ? value.trim() : null)),
  hrdfRatePercent: z.coerce.number().min(0).max(100).default(1),
  lindungEnabled: z.coerce.boolean().default(false),
  epfEmployerNumber: z
    .string()
    .max(50)
    .optional()
    .transform((value) => (value?.trim() ? value.trim() : null)),
  socsoEmployerCode: z
    .string()
    .max(50)
    .optional()
    .transform((value) => (value?.trim() ? value.trim() : null)),
  lhdnEmployerNumber: z
    .string()
    .max(20)
    .optional()
    .transform((value) => (value?.trim() ? value.trim() : null)),
  epfWageRounding: epfWageRoundingSchema.default("none"),
  lindungEmployerRatePercent: z.coerce.number().min(0).max(100).optional(),
  geofenceEnabled: z.coerce.boolean().default(false),
  latitude: z
    .union([z.coerce.number().min(-90).max(90), z.literal(""), z.null()])
    .optional()
    .transform((value) => (value === "" || value == null ? null : value)),
  longitude: z
    .union([z.coerce.number().min(-180).max(180), z.literal(""), z.null()])
    .optional()
    .transform((value) => (value === "" || value == null ? null : value)),
  geofenceRadiusM: z.coerce.number().int().min(25).max(5000).default(100),
  geofenceOutsideAction: z.enum(["flag", "block"]).default("flag"),
});

export const createBranchSchema = createBranchObjectSchema.superRefine((value, ctx) => {
  if (!isStateValidForCountry(value.country, value.state)) {
    ctx.addIssue({
      code: "custom",
      path: ["state"],
      message:
        value.country === "AU"
          ? "State must be an Australian state or territory."
          : "State must be a Malaysian state.",
    });
  }
});

export const updateBranchSchema = createBranchSchema;

export const createDepartmentSchema = z.object({
  name: z.string().min(1).max(200),
  branchId: z.string().uuid().optional().nullable(),
});

export const updateDepartmentSchema = createDepartmentSchema;

export const createShiftSchema = z.object({
  name: z.string().min(1).max(200),
  startTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Use HH:MM format"),
  endTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Use HH:MM format"),
  graceMinutes: z.coerce.number().int().min(0).max(180).default(0),
});

export const updateShiftSchema = createShiftSchema;

export const createHolidaySchema = z.object({
  name: z.string().min(1).max(200),
  holidayDate: holidayDateSchema,
  branchId: z.string().uuid().optional().nullable(),
});

export const updateHolidaySchema = createHolidaySchema;

export const importHolidaysSchema = z.object({
  branchId: z.union([z.literal("all"), z.string().uuid()]),
  year: z.coerce
    .number()
    .int()
    .refine(isHolidayYearAllowed, {
      message: `Import year must be within the current year ±${HOLIDAY_YEAR_WINDOW} years.`,
    }),
});

export const loadAustralianHolidaysSchema = importHolidaysSchema;

export const listHolidaysSchema = z.object({
  year: z.coerce.number().int(),
  branchId: z.string().default("all"),
  sort: z.enum(["date", "name", "scope", "created"]).default("date"),
  order: z.enum(["asc", "desc"]).default("asc"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(5).max(50).default(10),
});

export const leaveAccrualFrequencySchema = z.enum(["none", "monthly", "yearly"]);

export const createLeaveTypeSchema = z.object({
  name: z.string().min(1).max(200),
  entitlementDays: z.coerce.number().min(0).max(365).default(0),
  requiresAttachment: z.boolean().default(false),
  isUnpaid: z.boolean().default(false),
  accrualFrequency: leaveAccrualFrequencySchema.default("none"),
  monthlyAccrualRate: z.coerce.number().min(0).max(31).default(0),
  carryForwardEnabled: z.boolean().default(false),
  maxCarryForwardDays: z.coerce.number().min(0).max(365).default(0),
  carryForwardExpiryMonths: z.coerce.number().int().min(1).max(12).optional().nullable(),
  carryForwardExpiryCutoffDate: z.string().regex(/^(\d{2}-\d{2})?$/, "Use MM-DD format").optional().nullable(),
});

export const updateLeaveTypeSchema = createLeaveTypeSchema;

export const createPositionSchema = z.object({
  title: z.string().min(1, "Position title is required.").max(200),
  departmentId: z.string().uuid().optional().nullable(),
  description: z.string().max(500).optional().nullable(),
  isActive: z.boolean().default(true),
});

export const updatePositionSchema = createPositionSchema;

export const createRosterEntrySchema = z.object({
  employeeId: z.string().uuid(),
  shiftId: z.string().uuid(),
  workDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  notes: z.string().max(500).optional().nullable(),
});

export const reportScheduleSchema = z.enum(["daily", "weekly", "monthly"]);

export const claimPayrollTreatmentSchema = z.enum(["taxable", "reimbursement", "exclude"]);

export const createClaimTypeSchema = z.object({
  name: z.string().min(1, "Name is required").max(200),
  maxAmount: z.coerce.number().min(0).optional().nullable(),
  payrollTreatment: claimPayrollTreatmentSchema.default("reimbursement"),
  isMileage: z.boolean().default(false),
  ratePerKm: z.coerce.number().min(0).optional().nullable(),
  requiresReceipt: z.boolean().default(false),
});

export const updateClaimTypeSchema = createClaimTypeSchema;

export type CreateBranchInput = z.infer<typeof createBranchSchema>;
export type UpdateBranchInput = z.infer<typeof updateBranchSchema>;
export type CreateDepartmentInput = z.infer<typeof createDepartmentSchema>;
export type UpdateDepartmentInput = z.infer<typeof updateDepartmentSchema>;
export type CreatePositionInput = z.infer<typeof createPositionSchema>;
export type UpdatePositionInput = z.infer<typeof updatePositionSchema>;
export type CreateShiftInput = z.infer<typeof createShiftSchema>;
export type UpdateShiftInput = z.infer<typeof updateShiftSchema>;
export type CreateHolidayInput = z.infer<typeof createHolidaySchema>;
export type UpdateHolidayInput = z.infer<typeof updateHolidaySchema>;
export type CreateLeaveTypeInput = z.infer<typeof createLeaveTypeSchema>;
export type UpdateLeaveTypeInput = z.infer<typeof updateLeaveTypeSchema>;
export type CreateClaimTypeInput = z.infer<typeof createClaimTypeSchema>;
export type UpdateClaimTypeInput = z.infer<typeof updateClaimTypeSchema>;
export type ImportHolidaysInput = z.infer<typeof importHolidaysSchema>;
export type LoadAustralianHolidaysInput = z.infer<typeof loadAustralianHolidaysSchema>;
export type ListHolidaysInput = z.infer<typeof listHolidaysSchema>;


