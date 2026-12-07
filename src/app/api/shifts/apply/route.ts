import { NextResponse } from "next/server";
import { getServiceClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth/session";
import { sendPushToStaff } from "@/lib/push/send";
import type { Shift } from "@/lib/db";
import { formatDateLabel, shortTime } from "@/lib/date";

// POST /api/shifts/apply  { shiftId }  スタッフが緊急枠に応募
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "未認証" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const shiftId = body?.shiftId as string | undefined;
  if (!shiftId) return NextResponse.json({ error: "shiftId が必要" }, { status: 400 });

  const supabase = getServiceClient();

  // 対象シフトが自店舗の募集中緊急枠か確認
  const { data: shift } = await supabase
    .from("shifts")
    .select("*, sections(name)")
    .eq("id", shiftId)
    .eq("store_id", session.storeId)
    .maybeSingle<Shift & { sections: { name: string } | null }>();
  if (!shift || shift.status !== "open") {
    return NextResponse.json({ error: "応募できない枠です" }, { status: 400 });
  }

  const { error } = await supabase.from("shift_applications").upsert(
    {
      shift_id: shiftId,
      staff_id: session.staffId,
      status: "pending",
    },
    { onConflict: "shift_id,staff_id" }
  );
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // 管理者に応募があったことを通知（best-effort、失敗しても応募は成立）
  try {
    const { data: admins } = await supabase
      .from("staff")
      .select("id")
      .eq("store_id", session.storeId)
      .eq("role", "admin");
    const adminIds = (admins ?? []).map((a: { id: string }) => a.id);
    if (adminIds.length > 0) {
      await sendPushToStaff(adminIds, {
        title: "緊急枠に応募がありました",
        body: `${session.name} さん → ${formatDateLabel(shift.date)} ${shortTime(
          shift.start_time
        )}〜 ${shift.sections?.name ?? ""}`,
        url: "/admin/urgent",
      });
    }
  } catch (e) {
    console.error("応募通知エラー:", e);
  }

  return NextResponse.json({ success: true });
}
