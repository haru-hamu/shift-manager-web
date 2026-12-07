import { NextResponse } from "next/server";
import { getServiceClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth/session";
import { recomputeShiftStatus } from "@/lib/shiftStatus";
import type { Shift } from "@/lib/db";

async function assertShiftInStore(
  supabase: ReturnType<typeof getServiceClient>,
  shiftId: string,
  storeId: string
): Promise<boolean> {
  const { data } = await supabase
    .from("shifts")
    .select("id")
    .eq("id", shiftId)
    .eq("store_id", storeId)
    .maybeSingle<Pick<Shift, "id">>();
  return !!data;
}

// POST /api/admin/assign  { shiftId, staffId }  手動でスタッフを割り当て
export async function POST(request: Request) {
  const session = await requireAdmin();
  if (!session) return NextResponse.json({ error: "権限がありません" }, { status: 403 });

  const b = await request.json().catch(() => null);
  if (!b?.shiftId || !b?.staffId) {
    return NextResponse.json({ error: "shiftId/staffId が必要" }, { status: 400 });
  }
  const supabase = getServiceClient();
  if (!(await assertShiftInStore(supabase, b.shiftId, session.storeId))) {
    return NextResponse.json({ error: "対象が見つかりません" }, { status: 404 });
  }

  const { error } = await supabase.from("shift_assignments").upsert(
    { shift_id: b.shiftId, staff_id: b.staffId, assigned_via: "manual" },
    { onConflict: "shift_id,staff_id" }
  );
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await recomputeShiftStatus(supabase, b.shiftId);
  return NextResponse.json({ success: true });
}

// DELETE /api/admin/assign  { shiftId, staffId }  割当を外す
export async function DELETE(request: Request) {
  const session = await requireAdmin();
  if (!session) return NextResponse.json({ error: "権限がありません" }, { status: 403 });

  const b = await request.json().catch(() => null);
  if (!b?.shiftId || !b?.staffId) {
    return NextResponse.json({ error: "shiftId/staffId が必要" }, { status: 400 });
  }
  const supabase = getServiceClient();
  if (!(await assertShiftInStore(supabase, b.shiftId, session.storeId))) {
    return NextResponse.json({ error: "対象が見つかりません" }, { status: 404 });
  }

  const { error } = await supabase
    .from("shift_assignments")
    .delete()
    .eq("shift_id", b.shiftId)
    .eq("staff_id", b.staffId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await recomputeShiftStatus(supabase, b.shiftId);
  return NextResponse.json({ success: true });
}
