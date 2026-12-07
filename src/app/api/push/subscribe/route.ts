import { NextResponse } from "next/server";
import { getServiceClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth/session";

// POST /api/push/subscribe  { endpoint, keys: { p256dh, auth } }
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "未認証" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const endpoint = body?.endpoint as string | undefined;
  const p256dh = body?.keys?.p256dh as string | undefined;
  const auth = body?.keys?.auth as string | undefined;
  if (!endpoint || !p256dh || !auth) {
    return NextResponse.json({ error: "購読情報が不正です" }, { status: 400 });
  }

  const supabase = getServiceClient();
  // endpoint は unique。既存があれば staff_id を貼り替える。
  const { error } = await supabase.from("push_subscriptions").upsert(
    {
      staff_id: session.staffId,
      endpoint,
      p256dh,
      auth,
    },
    { onConflict: "endpoint" }
  );

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}

// DELETE /api/push/subscribe  { endpoint }
export async function DELETE(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "未認証" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const endpoint = body?.endpoint as string | undefined;
  if (!endpoint) return NextResponse.json({ error: "endpoint が必要" }, { status: 400 });

  const supabase = getServiceClient();
  await supabase
    .from("push_subscriptions")
    .delete()
    .eq("endpoint", endpoint)
    .eq("staff_id", session.staffId);

  return NextResponse.json({ success: true });
}
