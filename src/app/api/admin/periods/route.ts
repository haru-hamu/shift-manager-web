import { NextResponse } from "next/server";
import { getServiceClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth/session";
import { isValidDate } from "@/lib/date";
import { getPeriods, getPeriod, publishPeriod, finalizePeriod, syncPeriods } from "@/lib/periods";

// 提出期間の管理API（店長用）

// GET /api/admin/periods → 期間一覧（アクセスついでに自動遷移も実行）
export async function GET() {
  const session = await requireAdmin();
  if (!session) return NextResponse.json({ error: "権限がありません" }, { status: 403 });

  await syncPeriods(session.storeId);
  const periods = await getPeriods(session.storeId);
  return NextResponse.json({ data: periods });
}

// POST /api/admin/periods  { startDate, endDate, deadline, adjustUntil }
export async function POST(request: Request) {
  const session = await requireAdmin();
  if (!session) return NextResponse.json({ error: "権限がありません" }, { status: 403 });

  const b = await request.json().catch(() => null);
  const { startDate, endDate, deadline, adjustUntil } = b ?? {};
  if (![startDate, endDate, deadline, adjustUntil].every((d) => typeof d === "string" && isValidDate(d))) {
    return NextResponse.json({ error: "日付の形式が不正です" }, { status: 400 });
  }
  if (startDate > endDate) {
    return NextResponse.json({ error: "終了日は開始日以降にしてください" }, { status: 400 });
  }
  if (deadline > endDate) {
    return NextResponse.json({ error: "締切は期間の終了日までにしてください" }, { status: 400 });
  }
  if (adjustUntil < deadline) {
    return NextResponse.json({ error: "変更可能期限は締切以降にしてください" }, { status: 400 });
  }

  const supabase = getServiceClient();

  // 既存期間との重複チェック（範囲が1日でも重なればNG）
  const { data: overlapping } = await supabase
    .from("shift_periods")
    .select("id, start_date, end_date")
    .eq("store_id", session.storeId)
    .lte("start_date", endDate)
    .gte("end_date", startDate);
  if ((overlapping ?? []).length > 0) {
    return NextResponse.json(
      { error: "既存の提出期間と日付が重なっています" },
      { status: 400 }
    );
  }

  const { data, error } = await supabase
    .from("shift_periods")
    .insert({
      store_id: session.storeId,
      start_date: startDate,
      end_date: endDate,
      deadline,
      adjust_until: adjustUntil,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data });
}

// PATCH /api/admin/periods  { id, action: "publish" | "finalize" }
export async function PATCH(request: Request) {
  const session = await requireAdmin();
  if (!session) return NextResponse.json({ error: "権限がありません" }, { status: 403 });

  const b = await request.json().catch(() => null);
  const { id, action } = b ?? {};
  if (!id || !["publish", "finalize"].includes(action)) {
    return NextResponse.json({ error: "id / action が不正です" }, { status: 400 });
  }

  const period = await getPeriod(id);
  if (!period || period.store_id !== session.storeId) {
    return NextResponse.json({ error: "期間が見つかりません" }, { status: 404 });
  }

  if (action === "publish") {
    if (period.status !== "collecting") {
      return NextResponse.json({ error: "すでに公開済みです" }, { status: 400 });
    }
    const ok = await publishPeriod(period);
    if (!ok) return NextResponse.json({ error: "公開処理が競合しました。再読み込みしてください" }, { status: 409 });
  } else {
    if (period.status !== "adjusting") {
      return NextResponse.json({ error: "公開中の期間だけ確定にできます" }, { status: 400 });
    }
    await finalizePeriod(id);
  }

  return NextResponse.json({ success: true });
}

// DELETE /api/admin/periods  { id }（提出受付中のみ削除可）
export async function DELETE(request: Request) {
  const session = await requireAdmin();
  if (!session) return NextResponse.json({ error: "権限がありません" }, { status: 403 });

  const b = await request.json().catch(() => null);
  if (!b?.id) return NextResponse.json({ error: "id が必要です" }, { status: 400 });

  const supabase = getServiceClient();
  const { error } = await supabase
    .from("shift_periods")
    .delete()
    .eq("id", b.id)
    .eq("store_id", session.storeId)
    .eq("status", "collecting");

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
