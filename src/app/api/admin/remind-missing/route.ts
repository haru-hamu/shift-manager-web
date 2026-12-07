import { NextResponse } from "next/server";
import { getServiceClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth/session";
import { sendPushToStaff } from "@/lib/push/send";
import { isValidYearMonth } from "@/lib/date";
import type { Staff, Availability } from "@/lib/db";

// POST /api/admin/remind-missing  { ym }
// 対象月の希望シフトを1件も提出していないスタッフにのみリマインドPushを送る。
export async function POST(request: Request) {
  const session = await requireAdmin();
  if (!session) return NextResponse.json({ error: "権限がありません" }, { status: 403 });

  const b = await request.json().catch(() => null);
  const ym = b?.ym as string | undefined;
  if (!ym || !isValidYearMonth(ym)) {
    return NextResponse.json({ error: "ym が不正です" }, { status: 400 });
  }

  const supabase = getServiceClient();

  const { data: staffData } = await supabase
    .from("staff")
    .select("*")
    .eq("store_id", session.storeId)
    .eq("is_active", true);
  const staffList = (staffData ?? []) as Staff[];

  const { data: availData } = await supabase
    .from("availability")
    .select("staff_id")
    .eq("store_id", session.storeId)
    .gte("date", `${ym}-01`)
    .lte("date", `${ym}-31`);
  const submitted = new Set(
    ((availData ?? []) as Pick<Availability, "staff_id">[]).map((a) => a.staff_id)
  );

  // 未提出のスタッフ（管理者自身は除外）
  const targets = staffList
    .filter((s) => s.role !== "admin" && !submitted.has(s.id))
    .map((s) => s.id);

  let notified = 0;
  if (targets.length > 0) {
    notified = await sendPushToStaff(targets, {
      title: "シフト希望の提出をお願いします",
      body: `${ym} の希望シフトがまだ提出されていません。早めの提出をお願いします。`,
      url: "/staff/availability",
    });
  }

  return NextResponse.json({ success: true, targets: targets.length, notified });
}
