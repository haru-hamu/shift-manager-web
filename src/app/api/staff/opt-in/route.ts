import { NextResponse } from "next/server";
import { getServiceClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth/session";

// PATCH /api/staff/opt-in  { optIn: boolean }  緊急穴埋め通知のオプトイン切替
export async function PATCH(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "未認証" }, { status: 401 });

  const body = await request.json().catch(() => null);
  if (typeof body?.optIn !== "boolean") {
    return NextResponse.json({ error: "optIn が不正です" }, { status: 400 });
  }

  const supabase = getServiceClient();
  const { error } = await supabase
    .from("staff")
    .update({ urgent_fill_opt_in: body.optIn })
    .eq("id", session.staffId);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}

// GET /api/staff/opt-in  現在の状態
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "未認証" }, { status: 401 });
  const supabase = getServiceClient();
  const { data } = await supabase
    .from("staff")
    .select("urgent_fill_opt_in")
    .eq("id", session.staffId)
    .single();
  return NextResponse.json({ optIn: data?.urgent_fill_opt_in ?? false });
}
