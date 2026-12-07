import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/session";
import { isValidYearMonth } from "@/lib/date";
import { runGeneration } from "@/lib/shifts/run";
import { getPeriod } from "@/lib/periods";

// POST /api/admin/generate-shifts  { periodId } または { ym: "YYYY-MM" }
// テンプレート＋上書きから必要枠を解決し、提出希望（kind='ok'）を突き合わせて割り当てる。
// 既存の自動生成シフト(is_urgent=false)はこの範囲について作り直す（緊急枠は保持）。
export async function POST(request: Request) {
  const session = await requireAdmin();
  if (!session) return NextResponse.json({ error: "権限がありません" }, { status: 403 });

  const body = await request.json().catch(() => null);

  let from: string;
  let to: string;
  if (body?.periodId) {
    const period = await getPeriod(body.periodId);
    if (!period || period.store_id !== session.storeId) {
      return NextResponse.json({ error: "期間が見つかりません" }, { status: 404 });
    }
    from = period.start_date;
    to = period.end_date;
  } else if (body?.ym && isValidYearMonth(body.ym)) {
    from = `${body.ym}-01`;
    to = `${body.ym}-31`;
  } else {
    return NextResponse.json({ error: "periodId か ym を指定してください" }, { status: 400 });
  }

  try {
    const summary = await runGeneration(session.storeId, from, to);
    return NextResponse.json({ success: true, summary });
  } catch (e) {
    const message = e instanceof Error ? e.message : "生成に失敗しました";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
