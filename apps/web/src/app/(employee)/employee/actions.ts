"use server";

import { claimRequestSchema, leaveRequestSchema } from "@hrms/validation";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { headers } from "next/headers";

import { clockIn, clockOut } from "@/lib/employee/attendance";
import { createLeaveRequest } from "@/lib/employee/leave";
import { requireEmployeeContext } from "@/lib/employee/leave";
import { submitEmployeeRequest } from "@/lib/employee/submit-request";
import { requireModule } from "@/lib/entitlements";
import { formatMoney } from "@/lib/money";
import { loadOrganizationCurrency } from "@/lib/organization-display";
import { createClient } from "@/lib/supabase/server";
import { uploadOrganizationFile } from "@/lib/files/storage";
import { checkRateLimitDurable } from "@/lib/rate-limit";

export type EmployeeActionState = {
  error?: string;
  success?: string;
};

function readCheckbox(formData: FormData, name: string): boolean {
  return formData.get(name) === "on" || formData.get(name) === "true";
}

export async function applyLeave(
  _prev: EmployeeActionState,
  formData: FormData,
): Promise<EmployeeActionState> {
  try {
    const leaveTypeId = String(formData.get("leaveTypeId") ?? "");
    const file = formData.get("file");

    const { organizationId, session, employeeId } = await requireEmployeeContext();

    const rateLimit = await checkRateLimitDurable(`leave:${employeeId}`, 5, 60000, 3000);
    if (!rateLimit.allowed) {
      return { error: `Too many requests. Please try again in ${rateLimit.retryAfterSeconds} seconds.` };
    }
    const supabase = await createClient();
    const { data: leaveType, error: leaveTypeError } = await supabase
      .from("leave_types")
      .select("name, requires_attachment")
      .eq("id", leaveTypeId)
      .eq("organization_id", organizationId)
      .maybeSingle();

    if (leaveTypeError) throw new Error(leaveTypeError.message);
    if (!leaveType) throw new Error("Leave type not found.");

    let attachmentFileId = null;

    if (leaveType.requires_attachment) {
      if (!(file instanceof File) || file.size === 0) {
        return { error: `An attachment is required for ${leaveType.name}.` };
      }
    }

    if (file instanceof File && file.size > 0) {
      const { assertDocumentUpload, uploadOrganizationFile } = await import("@/lib/files/storage");
      assertDocumentUpload(file);
      const body = new Uint8Array(await file.arrayBuffer());
      attachmentFileId = await uploadOrganizationFile({
        organizationId,
        category: "leave-attachments",
        fileName: file.name,
        contentType: file.type || "application/octet-stream",
        body,
        uploadedByUserId: session.user.id,
      });
    }

    const parsed = leaveRequestSchema.safeParse({
      leaveTypeId,
      startDate: String(formData.get("startDate") ?? ""),
      endDate: String(formData.get("endDate") ?? ""),
      halfDay: readCheckbox(formData, "halfDay"),
      reason: String(formData.get("reason") ?? "").trim() || undefined,
      attachmentFileId: attachmentFileId || undefined,
    });

    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message ?? "Invalid leave request." };
    }

    const hoursRaw = String(formData.get("hours") ?? "").trim();
    const hours = hoursRaw ? Number(hoursRaw) : undefined;
    if (hours !== undefined && !Number.isFinite(hours)) {
      return { error: "Enter the number of leave hours." };
    }

    const requestId =
      hours === undefined
        ? await createLeaveRequest(parsed.data)
        : await createLeaveRequest(parsed.data, { hours });
    revalidatePath("/employee/leave");
    revalidatePath("/employee/dashboard");
    redirect(`/employee/leave/${requestId}?submitted=1`);
  } catch (error) {
    if (error instanceof Error && error.message === "NEXT_REDIRECT") throw error;
    return { error: error instanceof Error ? error.message : "Failed to apply leave." };
  }
}

export async function submitClaim(
  _prev: EmployeeActionState,
  formData: FormData,
): Promise<EmployeeActionState> {
  const isMileage = formData.get("isMileage") === "true";
  const distanceKmRaw = formData.get("distanceKm");
  const ratePerKmRaw = formData.get("ratePerKm");
  const originRaw = formData.get("origin");
  const destinationRaw = formData.get("destination");
  const receiptFile = formData.get("receipt");

  const parsed = claimRequestSchema.safeParse({
    claimTypeId: String(formData.get("claimTypeId") ?? ""),
    amount: String(formData.get("amount") ?? ""),
    receiptDate: String(formData.get("receiptDate") ?? ""),
    description: String(formData.get("description") ?? "").trim() || undefined,
    isMileage,
    distanceKm: distanceKmRaw ? String(distanceKmRaw) : undefined,
    ratePerKm: ratePerKmRaw ? String(ratePerKmRaw) : undefined,
    origin: originRaw ? String(originRaw).trim() : undefined,
    destination: destinationRaw ? String(destinationRaw).trim() : undefined,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid claim." };
  }

  try {
    await requireModule("claims");
    const { employeeId, organizationId, session } = await requireEmployeeContext();

    const rateLimit = await checkRateLimitDurable(`claim:${employeeId}`, 15, 60000, 2000);
    if (!rateLimit.allowed) {
      return { error: `Too many requests. Please try again in ${rateLimit.retryAfterSeconds} seconds.` };
    }
    const supabase = await createClient();

    let { data: claimType, error: claimTypeError } = await supabase
      .from("claim_types")
      .select("id, name, max_amount, is_mileage, rate_per_km, requires_receipt")
      .eq("id", parsed.data.claimTypeId)
      .eq("organization_id", organizationId)
      .maybeSingle();

    if (claimTypeError && claimTypeError.message.includes("requires_receipt")) {
      const fallback = await supabase
        .from("claim_types")
        .select("id, name, max_amount, is_mileage, rate_per_km")
        .eq("id", parsed.data.claimTypeId)
        .eq("organization_id", organizationId)
        .maybeSingle();
      claimType = fallback.data
        ? { ...fallback.data, requires_receipt: !fallback.data.is_mileage }
        : null;
      claimTypeError = fallback.error;
    }

    if (claimTypeError) throw new Error(claimTypeError.message);
    if (!claimType) return { error: "Claim type not found." };

    if (claimType.requires_receipt) {
      if (!(receiptFile instanceof File) || receiptFile.size === 0) {
        return { error: `A receipt attachment is required for ${claimType.name}.` };
      }
    }

    let attachmentFileId: string | null = null;
    let attachmentFileName: string | null = null;

    if (receiptFile instanceof File && receiptFile.size > 0) {
      const { assertDocumentUpload, uploadOrganizationFile } = await import("@/lib/files/storage");
      assertDocumentUpload({
        name: receiptFile.name,
        type: receiptFile.type || "application/octet-stream",
        size: receiptFile.size,
      });
      const fileBuffer = new Uint8Array(await receiptFile.arrayBuffer());
      attachmentFileId = await uploadOrganizationFile({
        organizationId,
        category: "claims",
        fileName: receiptFile.name,
        contentType: receiptFile.type || "application/octet-stream",
        body: fileBuffer,
        uploadedByUserId: session.user.id,
      });
      attachmentFileName = receiptFile.name;
    }

    const isMileage = Boolean(claimType.is_mileage);
    let finalAmount = Number(parsed.data.amount);
    let distanceKm: number | null = null;
    let ratePerKm: number | null = null;
    let origin: string | null = null;
    let destination: string | null = null;

    if (isMileage) {
      distanceKm = parsed.data.distanceKm ? Number(parsed.data.distanceKm) : null;
      if (!distanceKm || distanceKm <= 0) {
        return { error: "Please enter a valid travel distance in km." };
      }
      origin = parsed.data.origin?.trim() || null;
      destination = parsed.data.destination?.trim() || null;
      if (!origin || !destination) {
        return { error: "Please enter both origin and destination for mileage claims." };
      }
      ratePerKm = claimType.rate_per_km != null ? Number(claimType.rate_per_km) : Number(parsed.data.ratePerKm ?? 0);
      finalAmount = Number((distanceKm * ratePerKm).toFixed(2));
    }

    if (claimType.max_amount != null && finalAmount > Number(claimType.max_amount)) {
      return {
        error: `Amount exceeds maximum allowed (${formatMoney(
          Number(claimType.max_amount),
          await loadOrganizationCurrency(supabase, organizationId),
        )}).`,
      };
    }

    const { data, error } = await supabase
      .from("claims")
      .insert({
        organization_id: organizationId,
        employee_id: employeeId,
        claim_type_id: parsed.data.claimTypeId,
        amount: finalAmount.toFixed(2),
        receipt_date: parsed.data.receiptDate,
        description: parsed.data.description ?? null,
        is_mileage: isMileage,
        distance_km: distanceKm,
        rate_per_km: ratePerKm,
        origin,
        destination,
        receipt_file_id: attachmentFileId,
        status: "draft",
      })
      .select("id, claim_types(name)")
      .single();

    if (error || !data) throw new Error(error?.message ?? "Failed to submit claim.");

    await submitEmployeeRequest({
      requestType: "claim",
      sourceTable: "claims",
      sourceId: data.id,
      payload: {
        claimTypeName: claimType.name ?? "Claim",
        amount: finalAmount.toFixed(2),
        receiptDate: parsed.data.receiptDate,
        isMileage,
        attachmentFileId: attachmentFileId ?? undefined,
        attachmentFileName: attachmentFileName ?? undefined,
        ...(isMileage
          ? {
              origin,
              destination,
              distanceKm,
              ratePerKm,
            }
          : {}),
      },
    });

    revalidatePath("/employee/claims");
    revalidatePath("/employee/dashboard");
    return { success: "Claim submitted for approval." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to submit claim." };
  }
}

export async function submitOvertime(
  _prev: EmployeeActionState,
  formData: FormData,
): Promise<EmployeeActionState> {
  const workDate = String(formData.get("workDate") ?? "");
  const hours = String(formData.get("hours") ?? "");
  const rateType = String(formData.get("rateType") ?? "1.5");
  const reason = String(formData.get("reason") ?? "").trim() || undefined;

  if (!workDate || !hours) {
    return { error: "Work date and hours are required." };
  }

  try {
    await requireModule("ot");
    const { employeeId, organizationId } = await requireEmployeeContext();
    const supabase = await createClient();
    const monthStart = `${workDate.slice(0, 7)}-01`;
    const monthEnd = `${workDate.slice(0, 7)}-31`;
    const { data: monthRows } = await supabase
      .from("overtime_requests")
      .select("hours, status")
      .eq("organization_id", organizationId)
      .eq("employee_id", employeeId)
      .gte("work_date", monthStart)
      .lte("work_date", monthEnd)
      .in("status", ["draft", "pending", "approved"]);
    const monthHours =
      (monthRows ?? []).reduce((sum, row) => sum + Number(row.hours ?? 0), 0) + Number(hours);
    if (monthHours > 104) {
      return { error: `Overtime this month would be ${monthHours} hours. The limit is 104 hours.` };
    }

    const { data, error } = await supabase
      .from("overtime_requests")
      .insert({
        organization_id: organizationId,
        employee_id: employeeId,
        work_date: workDate,
        hours,
        rate_type: rateType,
        reason: reason ?? null,
        status: "draft",
      })
      .select("id")
      .single();

    if (error || !data) throw new Error(error?.message ?? "Failed to submit overtime.");

    await submitEmployeeRequest({
      requestType: "overtime",
      sourceTable: "overtime_requests",
      sourceId: data.id,
      payload: { workDate, hours, rateType, reason },
    });

    revalidatePath("/employee/overtime");
    revalidatePath("/employee/dashboard");
    return { success: "Overtime request submitted." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to submit overtime." };
  }
}

export async function submitReplacementCredit(
  _prev: EmployeeActionState,
  formData: FormData,
): Promise<EmployeeActionState> {
  const workDate = String(formData.get("workDate") ?? "");
  const creditDays = String(formData.get("creditDays") ?? "1");
  const description = String(formData.get("description") ?? "").trim() || undefined;

  if (!workDate) {
    return { error: "Work date is required." };
  }

  try {
    await requireModule("replacement");
    const { employeeId, organizationId } = await requireEmployeeContext();
    const supabase = await createClient();

    const { data, error } = await supabase
      .from("replacement_credits")
      .insert({
        organization_id: organizationId,
        employee_id: employeeId,
        work_date: workDate,
        credit_days: creditDays,
        description: description ?? null,
        status: "draft",
      })
      .select("id")
      .single();

    if (error || !data) throw new Error(error?.message ?? "Failed to submit replacement credit.");

    await submitEmployeeRequest({
      requestType: "replacement_credit",
      sourceTable: "replacement_credits",
      sourceId: data.id,
      payload: { workDate, creditDays, description },
    });

    revalidatePath("/employee/replacement-credit");
    revalidatePath("/employee/dashboard");
    return { success: "Replacement credit submitted." };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Failed to submit replacement credit.",
    };
  }
}

export async function submitLateReport(
  _prev: EmployeeActionState,
  formData: FormData,
): Promise<EmployeeActionState> {
  const requestDate = String(formData.get("requestDate") || formData.get("workDate") || "");
  const actualArrivalTime = String(
    formData.get("actualArrivalTime") || formData.get("arrivalTime") || "",
  );
  const reason = String(formData.get("reason") ?? "").trim() || undefined;

  if (!requestDate || !actualArrivalTime) {
    return { error: "Date and arrival time are required." };
  }

  try {
    const { employeeId, organizationId } = await requireEmployeeContext();
    const supabase = await createClient();

    const { data, error } = await supabase
      .from("late_requests")
      .insert({
        organization_id: organizationId,
        employee_id: employeeId,
        request_date: requestDate,
        actual_arrival_time: actualArrivalTime,
        reason: reason ?? null,
        status: "draft",
      })
      .select("id")
      .single();

    if (error || !data) throw new Error(error?.message ?? "Failed to submit late report.");

    await submitEmployeeRequest({
      requestType: "late",
      sourceTable: "late_requests",
      sourceId: data.id,
      payload: { requestDate, actualArrivalTime, reason },
    });

    revalidatePath("/employee/report-late");
    revalidatePath("/employee/dashboard");
    return { success: "Late report submitted." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to submit late report." };
  }
}

export async function submitManualAttendance(
  _prev: EmployeeActionState,
  formData: FormData,
): Promise<EmployeeActionState> {
  const requestDate = String(formData.get("requestDate") ?? "");
  const clockInTime = String(formData.get("clockInTime") ?? "") || null;
  const clockOutTime = String(formData.get("clockOutTime") ?? "") || null;
  const reason = String(formData.get("reason") ?? "").trim() || undefined;

  if (!requestDate) {
    return { error: "Date is required." };
  }

  try {
    const { employeeId, organizationId } = await requireEmployeeContext();
    const supabase = await createClient();

    const { data, error } = await supabase
      .from("attendance_requests")
      .insert({
        organization_id: organizationId,
        employee_id: employeeId,
        request_date: requestDate,
        clock_in_time: clockInTime,
        clock_out_time: clockOutTime,
        reason: reason ?? null,
        status: "draft",
      })
      .select("id")
      .single();

    if (error || !data) throw new Error(error?.message ?? "Failed to submit manual attendance.");

    await submitEmployeeRequest({
      requestType: "attendance",
      sourceTable: "attendance_requests",
      sourceId: data.id,
      payload: { requestDate, clockInTime, clockOutTime, reason },
    });

    revalidatePath("/employee/manual-attendance");
    revalidatePath("/employee/dashboard");
    return { success: "Manual attendance request submitted." };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Failed to submit manual attendance.",
    };
  }
}

export async function employeeClockIn(formData?: FormData): Promise<EmployeeActionState> {
  try {
    const { employeeId } = await requireEmployeeContext();
    const rateLimit = await checkRateLimitDurable(`clock_in:${employeeId}`, 5, 60000, 3000);
    if (!rateLimit.allowed) {
      return { error: `Too many requests. Please try again in ${rateLimit.retryAfterSeconds} seconds.` };
    }

    const latitudeRaw = formData ? String(formData.get("latitude") ?? "").trim() : "";
    const longitudeRaw = formData ? String(formData.get("longitude") ?? "").trim() : "";
    
    const headersList = await headers();
    const ipAddress = headersList.get("x-forwarded-for")?.split(",")[0] || 
                     headersList.get("x-real-ip") ||
                     "127.0.0.1";

    const selfie = formData?.get("selfie");
    let selfieFileId: string | null = null;
    if (selfie instanceof File && selfie.size > 0) {
      const { organizationId, session } = await requireEmployeeContext();
      selfieFileId = await uploadOrganizationFile({
        organizationId,
        category: "attendance-selfies",
        fileName: `clock-in-${Date.now()}.jpg`,
        contentType: selfie.type || "image/jpeg",
        body: new Uint8Array(await selfie.arrayBuffer()),
        uploadedByUserId: session.user.id,
      });
    }

    await clockIn({
      latitude: latitudeRaw ? Number(latitudeRaw) : null,
      longitude: longitudeRaw ? Number(longitudeRaw) : null,
      ipAddress,
      selfieFileId,
    });
    revalidatePath("/employee/attendance");
    revalidatePath("/employee/dashboard");
    return { success: "Clocked in successfully." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to clock in." };
  }
}

export async function employeeClockOut(): Promise<EmployeeActionState> {
  try {
    const { employeeId } = await requireEmployeeContext();
    const rateLimit = await checkRateLimitDurable(`clock_out:${employeeId}`, 5, 60000, 3000);
    if (!rateLimit.allowed) {
      return { error: `Too many requests. Please try again in ${rateLimit.retryAfterSeconds} seconds.` };
    }

    await clockOut();
    revalidatePath("/employee/attendance");
    revalidatePath("/employee/dashboard");
    return { success: "Clocked out successfully." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to clock out." };
  }
}

export async function updateEmployeePayrollDeclarationsAction(
  _prev: EmployeeActionState,
  formData: FormData,
): Promise<EmployeeActionState> {
  try {
    const { upsertEmployeePayrollDeclarations } = await import("@/lib/employee/payroll-declarations");
    await upsertEmployeePayrollDeclarations({
      zakatAnnual: Number(formData.get("zakatAnnual") ?? 0),
      zakatMonthly: Number(formData.get("zakatMonthly") ?? 0),
      otherReliefs: Number(formData.get("otherReliefs") ?? 0),
      voluntaryEpfExtraRate: Number(formData.get("voluntaryEpfExtraRate") ?? 0),
    });
    revalidatePath("/employee/profile/payroll");
    return { success: "Payroll declarations saved." };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Failed to save payroll declarations.",
    };
  }
}

export async function cancelLeaveAction(
  _prev: EmployeeActionState,
  formData: FormData,
): Promise<EmployeeActionState> {
  try {
    const requestId = String(formData.get("requestId") ?? "");
    const reason = String(formData.get("reason") ?? "").trim() || undefined;

    if (!requestId) {
      return { error: "Request ID is required." };
    }

    const { cancelLeaveRequest } = await import("@/lib/employee/leave");
    await cancelLeaveRequest(requestId, reason);

    revalidatePath("/employee/leave");
    revalidatePath(`/employee/leave/${requestId}`);
    revalidatePath("/employee/dashboard");
    revalidatePath("/employee/calendar");
    revalidatePath("/manager/approvals");
    revalidatePath("/manager/team-calendar");
    revalidatePath("/manager/team-leave");

    return { success: "Leave request cancelled." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to cancel leave request." };
  }
}

export async function revokeLeaveAction(
  _prev: EmployeeActionState,
  formData: FormData,
): Promise<EmployeeActionState> {
  try {
    const requestId = String(formData.get("requestId") ?? "");
    const reason = String(formData.get("reason") ?? "").trim() || undefined;

    if (!requestId) {
      return { error: "Request ID is required." };
    }

    const { revokeLeaveRequest } = await import("@/lib/employee/leave");
    await revokeLeaveRequest(requestId, reason);

    revalidatePath("/employee/leave");
    revalidatePath(`/employee/leave/${requestId}`);
    revalidatePath("/employee/dashboard");
    revalidatePath("/employee/calendar");
    revalidatePath("/manager/team-calendar");
    revalidatePath("/manager/team-leave");

    return { success: "Approved leave revoked." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to revoke leave." };
  }
}

export async function cancelClaimAction(
  _prev: EmployeeActionState,
  formData: FormData,
): Promise<EmployeeActionState> {
  try {
    const requestId = String(formData.get("requestId") ?? "");
    const reason = String(formData.get("reason") ?? "").trim() || undefined;

    if (!requestId) {
      return { error: "Request ID is required." };
    }

    const { cancelClaimRequest } = await import("@/lib/employee/requests");
    await cancelClaimRequest(requestId, reason);

    revalidatePath("/employee/claims");
    revalidatePath(`/employee/claims/${requestId}`);
    revalidatePath("/employee/dashboard");
    revalidatePath("/manager/approvals");

    return { success: "Claim request cancelled." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to cancel claim." };
  }
}

export async function revokeClaimAction(
  _prev: EmployeeActionState,
  formData: FormData,
): Promise<EmployeeActionState> {
  try {
    const requestId = String(formData.get("requestId") ?? "");
    const reason = String(formData.get("reason") ?? "").trim() || undefined;

    if (!requestId) {
      return { error: "Request ID is required." };
    }

    const { revokeClaimRequest } = await import("@/lib/employee/requests");
    await revokeClaimRequest(requestId, reason);

    revalidatePath("/employee/claims");
    revalidatePath(`/employee/claims/${requestId}`);
    revalidatePath("/employee/dashboard");
    revalidatePath("/manager/approvals");

    return { success: "Approved claim revoked." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to revoke claim." };
  }
}

export async function cancelOvertimeAction(
  _prev: EmployeeActionState,
  formData: FormData,
): Promise<EmployeeActionState> {
  try {
    const requestId = String(formData.get("requestId") ?? "");
    const reason = String(formData.get("reason") ?? "").trim() || undefined;

    if (!requestId) {
      return { error: "Request ID is required." };
    }

    const { cancelOvertimeRequest } = await import("@/lib/employee/requests");
    await cancelOvertimeRequest(requestId, reason);

    revalidatePath("/employee/overtime");
    revalidatePath(`/employee/overtime/${requestId}`);
    revalidatePath("/employee/dashboard");
    revalidatePath("/manager/approvals");

    return { success: "Overtime request cancelled." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to cancel overtime request." };
  }
}

export async function revokeOvertimeAction(
  _prev: EmployeeActionState,
  formData: FormData,
): Promise<EmployeeActionState> {
  try {
    const requestId = String(formData.get("requestId") ?? "");
    const reason = String(formData.get("reason") ?? "").trim() || undefined;

    if (!requestId) {
      return { error: "Request ID is required." };
    }

    const { revokeOvertimeRequest } = await import("@/lib/employee/requests");
    await revokeOvertimeRequest(requestId, reason);

    revalidatePath("/employee/overtime");
    revalidatePath(`/employee/overtime/${requestId}`);
    revalidatePath("/employee/dashboard");
    revalidatePath("/manager/approvals");

    return { success: "Approved overtime revoked." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to revoke overtime." };
  }
}

