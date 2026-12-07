import { NextResponse } from "next/server";
import { getServiceClient } from "@/lib/supabase/server";
import { verifyPin } from "@/lib/auth/password";
import { setSessionCookie } from "@/lib/auth/session";
import type { Staff, Store } from "@/lib/db";

// POST /api/auth/login  { storeCode, staffCode, pin }
export async function POST(request: Request) {
  let body: { storeCode?: string; staffCode?: string; pin?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "不正なリクエストです" }, { status: 400 });
  }

  const storeCode = (body.storeCode ?? "").trim();
  const staffCode = (body.staffCode ?? "").trim();
  const pin = (body.pin ?? "").trim();

  if (!storeCode || !staffCode || !pin) {
    return NextResponse.json(
      { error: "店舗コード・スタッフコード・PINをすべて入力してください" },
      { status: 400 }
    );
  }

  const supabase = getServiceClient();

  const { data: store } = await supabase
    .from("stores")
    .select("*")
    .eq("store_code", storeCode)
    .maybeSingle<Store>();

  if (!store) {
    return NextResponse.json({ error: "情報が正しくありません" }, { status: 401 });
  }

  const { data: staff } = await supabase
    .from("staff")
    .select("*")
    .eq("store_id", store.id)
    .eq("staff_code", staffCode)
    .maybeSingle<Staff>();

  if (!staff || !staff.is_active) {
    return NextResponse.json({ error: "情報が正しくありません" }, { status: 401 });
  }

  const ok = await verifyPin(pin, staff.pin_hash);
  if (!ok) {
    return NextResponse.json({ error: "情報が正しくありません" }, { status: 401 });
  }

  await setSessionCookie({
    staffId: staff.id,
    storeId: store.id,
    role: staff.role,
    name: staff.name,
  });

  return NextResponse.json({
    success: true,
    role: staff.role,
    redirect: staff.role === "admin" ? "/admin/generate" : "/staff/availability",
  });
}
