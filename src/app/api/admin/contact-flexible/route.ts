import { NextResponse } from "next/server";
import { getServiceClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth/session";
import { isValidDate, formatDateLabel } from "@/lib/date";
import { sendPushToStaff } from "@/lib/push/send";

// 「出れるけど出ない（△=flexible）」で提出したスタッフへの連絡機能。
// シフトに穴が空いたとき、その日に△を出していて、まだその日に入っていない人を
// 一覧して、選んだ人にPush通知でメッセージを送る。

export interface FlexibleCandidate {
  staff_id: string;
  name: string;
  staff_code: string;
  start_time: string;
  end_time: string;
  has_push: boolean;
}

// GET /api/admin/contact-flexible?date=YYYY-MM-DD → 候補一覧
export async function GET(request: Request) {
  const session = await requireAdmin();
  if (!session) return NextResponse.json({ error: "権限がありません" }, { status: 403 });

  const { searchParams } = new URL(request.url);
  const date = searchParams.get("date") ?? "";
  if (!isValidDate(date)) {
    return NextResponse.json({ error: "date が不正です" }, { status: 400 });
  }

  const supabase = getServiceClient();

  // その日に flexible を出しているスタッフ
  const { data: availData } = await supabase
    .from("availability")
    .select("staff_id, start_time, end_time, staff!inner(name, staff_code, is_active)")
    .eq("store_id", session.storeId)
    .eq("date", date)
    .eq("kind", "flexible");

  type AvailRow = {
    staff_id: string;
    start_time: string;
    end_time: string;
    staff: { name: string; staff_code: string; is_active: boolean };
  };
  const rows = ((availData ?? []) as unknown as AvailRow[]).filter(
    (r) => r.staff.is_active
  );
  if (rows.length === 0) return NextResponse.json({ data: [] });

  // その日すでにシフトに入っている人は除外
  const { data: shiftData } = await supabase
    .from("shifts")
    .select("id")
    .eq("store_id", session.storeId)
    .eq("date", date)
    .neq("status", "cancelled");
  const shiftIds = ((shiftData ?? []) as { id: string }[]).map((s) => s.id);

  const assignedSet = new Set<string>();
  if (shiftIds.length > 0) {
    const { data: assignData } = await supabase
      .from("shift_assignments")
      .select("staff_id")
      .in("shift_id", shiftIds);
    for (const a of (assignData ?? []) as { staff_id: string }[]) {
      assignedSet.add(a.staff_id);
    }
  }

  // Push購読の有無（通知が届くかどうかを店長に見せる）
  const staffIds = rows.map((r) => r.staff_id);
  const { data: pushData } = await supabase
    .from("push_subscriptions")
    .select("staff_id")
    .in("staff_id", staffIds);
  const pushSet = new Set(
    ((pushData ?? []) as { staff_id: string }[]).map((p) => p.staff_id)
  );

  const candidates: FlexibleCandidate[] = rows
    .filter((r) => !assignedSet.has(r.staff_id))
    .map((r) => ({
      staff_id: r.staff_id,
      name: r.staff.name,
      staff_code: r.staff.staff_code,
      start_time: r.start_time,
      end_time: r.end_time,
      has_push: pushSet.has(r.staff_id),
    }));

  return NextResponse.json({ data: candidates });
}

// POST /api/admin/contact-flexible  { date, staffIds, message? }
export async function POST(request: Request) {
  const session = await requireAdmin();
  if (!session) return NextResponse.json({ error: "権限がありません" }, { status: 403 });

  const b = await request.json().catch(() => null);
  const { date, staffIds, message } = b ?? {};
  if (!isValidDate(date ?? "") || !Array.isArray(staffIds) || staffIds.length === 0) {
    return NextResponse.json({ error: "date / staffIds が不正です" }, { status: 400 });
  }

  const supabase = getServiceClient();
  // 自店舗のスタッフだけに送れるよう検証
  const { data: staffData } = await supabase
    .from("staff")
    .select("id")
    .eq("store_id", session.storeId)
    .in("id", staffIds);
  const validIds = ((staffData ?? []) as { id: string }[]).map((s) => s.id);
  if (validIds.length === 0) {
    return NextResponse.json({ error: "対象スタッフが見つかりません" }, { status: 400 });
  }

  const body =
    typeof message === "string" && message.trim()
      ? message.trim()
      : `${formatDateLabel(date)} のシフトに空きが出ました。入れる場合は店長まで連絡してください。`;

  const notified = await sendPushToStaff(validIds, {
    title: "シフト穴埋めのお願い",
    body,
    url: "/staff/shifts",
  });

  return NextResponse.json({ success: true, targets: validIds.length, notified });
}
