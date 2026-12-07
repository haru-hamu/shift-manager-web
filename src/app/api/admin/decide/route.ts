import { NextResponse } from "next/server";
import { getServiceClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth/session";
import { recomputeShiftStatus } from "@/lib/shiftStatus";
import { sendPushToStaff } from "@/lib/push/send";
import { formatDateLabel, shortTime } from "@/lib/date";
import type { ShiftApplication, Shift } from "@/lib/db";

// POST /api/admin/decide  { applicationId, decision: 'approve' | 'reject' }
export async function POST(request: Request) {
  const session = await requireAdmin();
  if (!session) return NextResponse.json({ error: "権限がありません" }, { status: 403 });

  const b = await request.json().catch(() => null);
  if (!b?.applicationId || !["approve", "reject"].includes(b?.decision)) {
    return NextResponse.json({ error: "パラメータが不正です" }, { status: 400 });
  }

  const supabase = getServiceClient();

  // 応募＋対象シフトを取得し、店舗を確認
  const { data: app } = await supabase
    .from("shift_applications")
    .select("*, shifts!inner(id, store_id, required_count, date, start_time, end_time, sections(name))")
    .eq("id", b.applicationId)
    .maybeSingle<
      ShiftApplication & {
        shifts: Pick<Shift, "id" | "store_id" | "required_count" | "date" | "start_time" | "end_time"> & {
          sections: { name: string } | null;
        };
      }
    >();

  if (!app || app.shifts.store_id !== session.storeId) {
    return NextResponse.json({ error: "対象が見つかりません" }, { status: 404 });
  }

  const shiftId = app.shifts.id;

  if (b.decision === "approve") {
    // 割当を作成
    await supabase.from("shift_assignments").upsert(
      { shift_id: shiftId, staff_id: app.staff_id, assigned_via: "application" },
      { onConflict: "shift_id,staff_id" }
    );
    await supabase
      .from("shift_applications")
      .update({ status: "approved", decided_at: new Date().toISOString() })
      .eq("id", app.id);

    await recomputeShiftStatus(supabase, shiftId);

    // 定員に達したら残りのpending応募を自動却下
    const { count } = await supabase
      .from("shift_assignments")
      .select("id", { count: "exact", head: true })
      .eq("shift_id", shiftId);
    if ((count ?? 0) >= app.shifts.required_count) {
      await supabase
        .from("shift_applications")
        .update({ status: "rejected", decided_at: new Date().toISOString() })
        .eq("shift_id", shiftId)
        .eq("status", "pending");
    }

    // 承認されたスタッフに通知
    try {
      await sendPushToStaff([app.staff_id], {
        title: "シフトが確定しました",
        body: `${formatDateLabel(app.shifts.date)} ${shortTime(app.shifts.start_time)}〜${shortTime(
          app.shifts.end_time
        )} ${app.shifts.sections?.name ?? ""} が確定しました`,
        url: "/staff/shifts",
      });
    } catch (e) {
      console.error("承認通知エラー:", e);
    }
  } else {
    await supabase
      .from("shift_applications")
      .update({ status: "rejected", decided_at: new Date().toISOString() })
      .eq("id", app.id);
  }

  return NextResponse.json({ success: true });
}
