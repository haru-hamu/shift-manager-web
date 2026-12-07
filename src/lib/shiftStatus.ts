import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

// あるシフトの割当数と required_count を比べて status を filled/open に更新する。
// 緊急枠(is_urgent=true)は「必要数が埋まったら filled」ではなく、承認により
// 個別に埋まるので同じロジックで良い（required_count に達したら filled）。
export async function recomputeShiftStatus(
  supabase: SupabaseClient,
  shiftId: string
): Promise<void> {
  const { data: shift } = await supabase
    .from("shifts")
    .select("required_count, status")
    .eq("id", shiftId)
    .single();
  if (!shift || shift.status === "cancelled") return;

  const { count } = await supabase
    .from("shift_assignments")
    .select("id", { count: "exact", head: true })
    .eq("shift_id", shiftId);

  const assigned = count ?? 0;
  const status = assigned >= shift.required_count ? "filled" : "open";
  await supabase.from("shifts").update({ status }).eq("id", shiftId);
}
