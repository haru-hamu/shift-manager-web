import { NextResponse } from "next/server";
import { getServiceClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth/session";
import { isValidDate, isValidYearMonth } from "@/lib/date";
import type { Availability, AvailabilityKind } from "@/lib/db";

const KINDS: AvailabilityKind[] = ["ok", "flexible", "ng"];

// GET /api/availability?from=YYYY-MM-DD&to=YYYY-MM-DD（または ?ym=YYYY-MM）
// → 自分の希望シフト一覧
export async function GET(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "未認証" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const ym = searchParams.get("ym");
  let from = searchParams.get("from") ?? "";
  let to = searchParams.get("to") ?? "";
  if (ym && isValidYearMonth(ym)) {
    from = `${ym}-01`;
    to = `${ym}-31`;
  }
  if (!isValidDate(from) || !isValidDate(to)) {
    return NextResponse.json({ error: "from/to が不正です" }, { status: 400 });
  }

  const supabase = getServiceClient();
  const { data, error } = await supabase
    .from("availability")
    .select("*")
    .eq("staff_id", session.staffId)
    .gte("date", from)
    .lte("date", to)
    .order("date")
    .order("start_time");

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data: data as Availability[] });
}

/** その日付が「提出・修正できる期間」に入っているか確認する */
async function assertEditable(storeId: string, date: string): Promise<string | null> {
  const supabase = getServiceClient();
  const { data } = await supabase
    .from("shift_periods")
    .select("id, status")
    .eq("store_id", storeId)
    .lte("start_date", date)
    .gte("end_date", date)
    .limit(1);
  const period = (data ?? [])[0];
  if (!period) return "この日はまだ提出期間が作られていません";
  if (period.status === "final") return "この期間のシフトは確定済みのため変更できません";
  return null;
}

// PUT /api/availability  { date, kind: "ok"|"flexible"|"ng", startTime?, endTime?, note? }
// その日の自分の希望を丸ごと置き換える（1日1エントリ運用）。
export async function PUT(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "未認証" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const { date, kind } = body ?? {};
  if (!date || !isValidDate(date)) {
    return NextResponse.json({ error: "date が不正です" }, { status: 400 });
  }
  if (!KINDS.includes(kind)) {
    return NextResponse.json({ error: "kind が不正です" }, { status: 400 });
  }

  const editErr = await assertEditable(session.storeId, date);
  if (editErr) return NextResponse.json({ error: editErr }, { status: 400 });

  // ng（予定あり）は時間を持たない。ok/flexible は時間必須。
  let startTime = "00:00";
  let endTime = "23:59";
  if (kind !== "ng") {
    startTime = body.startTime;
    endTime = body.endTime;
    if (!startTime || !endTime) {
      return NextResponse.json({ error: "開始・終了時刻は必須です" }, { status: 400 });
    }
    if (startTime >= endTime) {
      return NextResponse.json({ error: "終了時刻は開始より後にしてください" }, { status: 400 });
    }
  }

  const supabase = getServiceClient();
  // その日の既存行を消してから1行入れる（時間変更で行が増殖しないように）
  const { error: delErr } = await supabase
    .from("availability")
    .delete()
    .eq("staff_id", session.staffId)
    .eq("date", date);
  if (delErr) return NextResponse.json({ error: delErr.message }, { status: 500 });

  const { data, error } = await supabase
    .from("availability")
    .insert({
      store_id: session.storeId,
      staff_id: session.staffId,
      date,
      start_time: startTime,
      end_time: endTime,
      kind,
      note: body.note ?? null,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data });
}

// POST は旧UI互換（kind='ok' 固定の追加）
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "未認証" }, { status: 401 });

  const body = await request.json().catch(() => null);
  if (!body?.date || !body?.startTime || !body?.endTime) {
    return NextResponse.json({ error: "日付・開始・終了は必須です" }, { status: 400 });
  }
  if (body.startTime >= body.endTime) {
    return NextResponse.json({ error: "終了時刻は開始より後にしてください" }, { status: 400 });
  }

  const editErr = await assertEditable(session.storeId, body.date);
  if (editErr) return NextResponse.json({ error: editErr }, { status: 400 });

  const supabase = getServiceClient();
  const { data, error } = await supabase
    .from("availability")
    .upsert(
      {
        store_id: session.storeId,
        staff_id: session.staffId,
        date: body.date,
        start_time: body.startTime,
        end_time: body.endTime,
        kind: "ok",
        note: body.note ?? null,
      },
      { onConflict: "staff_id,date,start_time,end_time" }
    )
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data });
}

// DELETE /api/availability  { id } または { date }（その日の希望を取り消す）
export async function DELETE(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "未認証" }, { status: 401 });

  const body = await request.json().catch(() => null);
  if (!body?.id && !body?.date) {
    return NextResponse.json({ error: "id か date が必要です" }, { status: 400 });
  }

  const supabase = getServiceClient();
  let query = supabase.from("availability").delete().eq("staff_id", session.staffId);
  if (body.id) query = query.eq("id", body.id);
  else query = query.eq("date", body.date);

  const { error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
