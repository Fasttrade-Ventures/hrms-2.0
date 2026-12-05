"use server";

import { recognitionPost } from "@hrms/domain";
import { revalidatePath } from "next/cache";

import { requireEmployeeContext } from "@/lib/employee/leave";
import { createClient } from "@/lib/supabase/server";

export type RecognitionActionState = {
  error?: string;
  success?: string;
};

export async function postRecognitionAction(
  _prev: RecognitionActionState,
  formData: FormData,
): Promise<RecognitionActionState> {
  try {
    const { organizationId, employeeId } = await requireEmployeeContext();
    const toEmployeeId = String(formData.get("toEmployeeId") ?? "").trim();
    const body = String(formData.get("body") ?? "");

    if (!toEmployeeId) {
      return { error: "Choose someone in your organisation." };
    }

    const supabase = await createClient();
    const { data: recipient, error: recipientError } = await supabase
      .from("employees")
      .select("id, manager_employee_id, status")
      .eq("id", toEmployeeId)
      .eq("organization_id", organizationId)
      .maybeSingle();

    if (recipientError) throw new Error(recipientError.message);
    if (!recipient || recipient.status !== "active") {
      return { error: "Choose someone in your organisation." };
    }

    const posted = recognitionPost({
      fromEmployeeId: employeeId,
      toEmployeeId: recipient.id,
      authorIsManager: recipient.manager_employee_id === employeeId,
      body,
    });

    const { error: insertError } = await supabase.from("recognitions").insert({
      organization_id: organizationId,
      from_employee_id: employeeId,
      to_employee_id: recipient.id,
      kind: posted.kind,
      body: posted.body,
    });

    if (insertError) throw new Error(insertError.message);

    revalidatePath("/employee/dashboard");
    return { success: "Sent. It is on their home now." };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Could not send recognition.",
    };
  }
}
