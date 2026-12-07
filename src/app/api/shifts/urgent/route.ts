import { NextResponse } from "next/server";
import { getServiceClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth/session";
import type { Shift, ShiftApplication } from "@/lib/db";

// GET /api/shifts/urgent  募集中の緊急枠一覧＋自分の応募状況
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "未認証" }, { status: 401 });

  const supabase = getServiceClient();
  const today = new Date().toISOString().slice(0, 10);

  const { data: shifts } = await supabase
    .from("shifts")
    .select("*, sections(name)")
    .eq("store_id", session.storeId)
    .eq("is_urgent", true)
    .eq("status", "open")
    .gte("date", today)
    .order("date")
    .order("start_time");

  const { data: apps } = await supabase
    .from("shift_applications")
    .select("*")
    .eq("staff_id", session.staffId);

  const appByShift = new Map<string, ShiftApplication>();
  for (const a of (apps ?? []) as ShiftApplication[]) {
    appByShift.set(a.shift_id, a);
  }

  const data = ((shifts ?? []) as (Shift & { sections: { name: string } | null })[]).map(
    (s) => ({
      ...s,
      section_name: s.sections?.name ?? "",
      myApplicationStatus: appByShift.get(s.id)?.status ?? null,
    })
  );

  return NextResponse.json({ data });
}
