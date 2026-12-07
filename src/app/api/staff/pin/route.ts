import { NextResponse } from "next/server";
import { getServiceClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth/session";
import { hashPin, verifyPin } from "@/lib/auth/password";
import type { Staff } from "@/lib/db";

// POST /api/staff/pin  { currentPin, newPin }
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "未認証" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const currentPin = (body?.currentPin ?? "").trim();
  const newPin = (body?.newPin ?? "").trim();
  if (!/^\d{4}$/.test(newPin)) {
    return NextResponse.json({ error: "新しいPINは4桁の数字にしてください" }, { status: 400 });
  }

  const supabase = getServiceClient();
  const { data: staff } = await supabase
    .from("staff")
    .select("*")
    .eq("id", session.staffId)
    .single<Staff>();
  if (!staff) return NextResponse.json({ error: "スタッフが見つかりません" }, { status: 404 });

  const ok = await verifyPin(currentPin, staff.pin_hash);
  if (!ok) return NextResponse.json({ error: "現在のPINが違います" }, { status: 401 });

  const newHash = await hashPin(newPin);
  const { error } = await supabase
    .from("staff")
    .update({ pin_hash: newHash })
    .eq("id", session.staffId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ success: true });
}
