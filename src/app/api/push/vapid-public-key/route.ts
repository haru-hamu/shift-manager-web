import { NextResponse } from "next/server";

// クライアントが購読を作る際に必要な VAPID 公開鍵を返す（公開して問題ない値）。
export async function GET() {
  const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!key) {
    return NextResponse.json({ error: "VAPID公開鍵が未設定" }, { status: 500 });
  }
  return NextResponse.json({ key });
}
