import { NextResponse } from "next/server";
import { getServiceClient } from "@/lib/supabase/server";
import { syncPeriods } from "@/lib/periods";
import { sendPushToStaff } from "@/lib/push/send";
import { todayStr, addDays, formatRangeLabel } from "@/lib/date";
import type { ShiftPeriod, Staff } from "@/lib/db";

// GET /api/cron/daily — Vercel Cron から毎日1回呼ばれる。
// 1) 締切を過ぎた期間の自動公開 / 変更期間が終わった期間の確定
// 2) 締切3日前・1日前に未提出スタッフへリマインドPush
// 認証: Vercel Cron が付ける Authorization: Bearer <CRON_SECRET> を検証する。
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = request.headers.get("authorization");
  if (!secret || auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const supabase = getServiceClient();
  const today = todayStr();

  const { data: stores } = await supabase.from("stores").select("id");
  let reminded = 0;

  for (const store of (stores ?? []) as { id: string }[]) {
    await syncPeriods(store.id);

    // 締切3日前・1日前のリマインド
    const { data: periodsData } = await supabase
      .from("shift_periods")
      .select("*")
      .eq("store_id", store.id)
      .eq("status", "collecting");

    for (const p of (periodsData ?? []) as ShiftPeriod[]) {
      const isReminderDay = p.deadline === addDays(today, 3) || p.deadline === addDays(today, 1);
      if (!isReminderDay) continue;

      const { data: staffData } = await supabase
        .from("staff")
        .select("*")
        .eq("store_id", store.id)
        .eq("is_active", true);
      const staffList = (staffData ?? []) as Staff[];

      const { data: availData } = await supabase
        .from("availability")
        .select("staff_id")
        .eq("store_id", store.id)
        .gte("date", p.start_date)
        .lte("date", p.end_date);
      const submitted = new Set(
        ((availData ?? []) as { staff_id: string }[]).map((a) => a.staff_id)
      );

      const targets = staffList
        .filter((s) => s.role !== "admin" && !submitted.has(s.id))
        .map((s) => s.id);

      if (targets.length > 0) {
        const label = formatRangeLabel(p.start_date, p.end_date);
        reminded += await sendPushToStaff(targets, {
          title: "シフト希望の提出をお願いします",
          body: `${label} の希望シフトが未提出です。締切は ${p.deadline.slice(5).replace("-", "/")} です。`,
          url: "/staff/availability",
        });
      }
    }
  }

  return NextResponse.json({ success: true, reminded });
}
