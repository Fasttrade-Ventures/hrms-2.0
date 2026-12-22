import { createClient } from "@/lib/supabase/server";

import type { RecognitionPost } from "@/lib/recognition/types";

export async function loadRecognitionHome(organizationId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("recognition_feed", {
    p_org: organizationId,
    p_tab: "received",
    p_limit: 3,
  });
  return { notes: (data ?? []) as RecognitionPost[], notesUnavailable: !!error };
}
