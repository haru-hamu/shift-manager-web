import "server-only";
import { getServiceClient } from "@/lib/supabase/server";
import { todayStr, formatRangeLabel } from "@/lib/date";
import { runGeneration } from "@/lib/shifts/run";
import { sendPushToStaff } from "@/lib/push/send";
import type { ShiftPeriod } from "@/lib/db";

// 提出期間のライフサイクル管理。
// cron や常駐プロセスなしで動かすため、画面・APIアクセスのたびに
// syncPeriods() を呼んで「締切を過ぎていたら公開」「変更期間が終わっていたら確定」を
// 遅延実行する（Vercel Cron を併用すればアクセスがない日もその日のうちに遷移する）。

export async function getPeriods(storeId: string): Promise<ShiftPeriod[]> {
  const supabase = getServiceClient();
  const { data } = await supabase
    .from("shift_periods")
    .select("*")
    .eq("store_id", storeId)
    .order("start_date", { ascending: false });
  return (data ?? []) as ShiftPeriod[];
}

export async function getPeriod(periodId: string): Promise<ShiftPeriod | null> {
  const supabase = getServiceClient();
  const { data } = await supabase
    .from("shift_periods")
    .select("*")
    .eq("id", periodId)
    .single();
  return (data as ShiftPeriod) ?? null;
}

/** 期限切れの期間を自動遷移させる。ページ/API から気軽に呼んでよい（変化がなければ select 1回だけ）。 */
export async function syncPeriods(storeId: string): Promise<void> {
  const supabase = getServiceClient();
  const today = todayStr();

  const { data } = await supabase
    .from("shift_periods")
    .select("*")
    .eq("store_id", storeId)
    .neq("status", "final");
  const periods = (data ?? []) as ShiftPeriod[];

  for (const p of periods) {
    if (p.status === "collecting" && p.deadline < today) {
      await publishPeriod(p);
    } else if (p.status === "adjusting" && p.adjust_until < today) {
      await finalizePeriod(p.id);
    }
  }
}

/**
 * 期間を公開する: シフトを自動生成し adjusting へ。全スタッフにPush通知。
 * 条件付きUPDATEで多重実行（同時アクセスや手動＋自動の競合）を防ぐ。
 */
export async function publishPeriod(period: ShiftPeriod): Promise<boolean> {
  const supabase = getServiceClient();

  const { data: locked } = await supabase
    .from("shift_periods")
    .update({ status: "adjusting", published_at: new Date().toISOString() })
    .eq("id", period.id)
    .eq("status", "collecting")
    .select("id");
  if (!locked || locked.length === 0) return false; // 別の実行が先に公開した

  await runGeneration(period.store_id, period.start_date, period.end_date);

  // 全アクティブスタッフに公開を通知（失敗しても公開自体は成立させる）
  try {
    const { data: staff } = await supabase
      .from("staff")
      .select("id")
      .eq("store_id", period.store_id)
      .eq("is_active", true);
    const label = formatRangeLabel(period.start_date, period.end_date);
    await sendPushToStaff(
      (staff ?? []).map((s: { id: string }) => s.id),
      {
        title: "シフトが公開されました",
        body: `${label} のシフトが公開されました。${formatDeadline(period.adjust_until)}までは変更される可能性があります。`,
        url: "/staff/shifts",
      }
    );
  } catch (e) {
    console.error("公開通知の送信に失敗:", e);
  }
  return true;
}

/** 期間を確定にする（変更可能期間の終了） */
export async function finalizePeriod(periodId: string): Promise<void> {
  const supabase = getServiceClient();
  await supabase
    .from("shift_periods")
    .update({ status: "final", finalized_at: new Date().toISOString() })
    .eq("id", periodId)
    .eq("status", "adjusting");
}

function formatDeadline(dateStr: string): string {
  const [, m, d] = dateStr.split("-").map(Number);
  return `${m}/${d}`;
}
