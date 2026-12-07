import { NextResponse } from "next/server";
import { getServiceClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth/session";
import { sendPushToStaff } from "@/lib/push/send";
import { formatDateLabel, shortTime } from "@/lib/date";
import type { Shift, ShiftApplication } from "@/lib/db";

// GET /api/admin/urgent  募集中の緊急枠＋応募一覧
export async function GET() {
  const session = await requireAdmin();
  if (!session) return NextResponse.json({ error: "権限がありません" }, { status: 403 });

  const supabase = getServiceClient();
  const today = new Date().toISOString().slice(0, 10);

  const { data: shifts } = await supabase
    .from("shifts")
    .select("*, sections(name)")
    .eq("store_id", session.storeId)
    .eq("is_urgent", true)
    .gte("date", today)
    .order("date");

  const shiftRows = (shifts ?? []) as (Shift & { sections: { name: string } | null })[];
  const shiftIds = shiftRows.map((s) => s.id);

  let apps: (ShiftApplication & { staff: { name: string } | null })[] = [];
  if (shiftIds.length > 0) {
    const { data } = await supabase
      .from("shift_applications")
      .select("*, staff(name)")
      .in("shift_id", shiftIds);
    apps = (data ?? []) as (ShiftApplication & { staff: { name: string } | null })[];
  }

  const data = shiftRows.map((s) => ({
    ...s,
    section_name: s.sections?.name ?? "",
    applications: apps
      .filter((a) => a.shift_id === s.id)
      .map((a) => ({
        id: a.id,
        staff_id: a.staff_id,
        staff_name: a.staff?.name ?? "",
        status: a.status,
      })),
  }));

  return NextResponse.json({ data });
}

// POST /api/admin/urgent  { date, sectionId, startTime, endTime, requiredCount, note? }
// 緊急枠を作成し、オプトイン済み＆対応可セクションのスタッフにのみPush通知する。
export async function POST(request: Request) {
  const session = await requireAdmin();
  if (!session) return NextResponse.json({ error: "権限がありません" }, { status: 403 });

  const b = await request.json().catch(() => null);
  if (!b?.date || !b?.sectionId || !b?.startTime || !b?.endTime) {
    return NextResponse.json({ error: "入力が不足しています" }, { status: 400 });
  }
  const requiredCount = Number(b.requiredCount ?? 1);

  const supabase = getServiceClient();
  const { data: shift, error } = await supabase
    .from("shifts")
    .upsert(
      {
        store_id: session.storeId,
        section_id: b.sectionId,
        date: b.date,
        start_time: b.startTime,
        end_time: b.endTime,
        required_count: requiredCount,
        status: "open",
        is_urgent: true,
        note: b.note ?? null,
      },
      { onConflict: "store_id,section_id,date,start_time,end_time" }
    )
    .select("*, sections(name)")
    .single<Shift & { sections: { name: string } | null }>();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // 通知対象: オプトイン済み & そのセクション対応可
  const { data: qualified } = await supabase
    .from("staff_sections")
    .select("staff_id, staff!inner(store_id, urgent_fill_opt_in, is_active)")
    .eq("section_id", b.sectionId);

  const qualifiedRows = (qualified ?? []) as unknown as {
    staff_id: string;
    staff: { store_id: string; urgent_fill_opt_in: boolean; is_active: boolean } | null;
  }[];
  const targetIds = qualifiedRows
    .filter((row) => {
      const st = row.staff;
      return !!st && st.store_id === session.storeId && st.urgent_fill_opt_in && st.is_active;
    })
    .map((row) => row.staff_id);

  let notified = 0;
  if (targetIds.length > 0) {
    try {
      notified = await sendPushToStaff([...new Set<string>(targetIds)], {
        title: "急なシフトの募集",
        body: `${formatDateLabel(shift.date)} ${shortTime(shift.start_time)}〜${shortTime(
          shift.end_time
        )} ${shift.sections?.name ?? ""} を募集中です`,
        url: "/staff/urgent",
      });
    } catch (e) {
      console.error("緊急通知エラー:", e);
    }
  }

  return NextResponse.json({ success: true, notified, targets: targetIds.length });
}
