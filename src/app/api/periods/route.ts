import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { getPeriods, syncPeriods } from "@/lib/periods";

// GET /api/periods → スタッフ向けの期間一覧（自動遷移も実行）
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "未認証" }, { status: 401 });

  await syncPeriods(session.storeId);
  const periods = await getPeriods(session.storeId);
  return NextResponse.json({ data: periods });
}
