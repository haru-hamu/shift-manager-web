import "server-only";
import webpush from "web-push";
import { getServiceClient } from "@/lib/supabase/server";
import type { PushSubscriptionRow } from "@/lib/db";

// Web Push 送信ラッパー。VAPID鍵で署名して各端末のPushサービスに送る。
// LINEのような送信数上限はない。失効した購読(410/404)はDBから削除する。

let configured = false;

function ensureConfigured() {
  if (configured) return;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT || "mailto:admin@example.com";
  if (!publicKey || !privateKey) {
    throw new Error(
      "VAPID鍵が設定されていません。`npx web-push generate-vapid-keys` で生成し .env.local に設定してください。"
    );
  }
  webpush.setVapidDetails(subject, publicKey, privateKey);
  configured = true;
}

export interface PushPayload {
  title: string;
  body: string;
  url?: string; // 通知クリック時に開くパス
}

/**
 * 指定したスタッフID群の全端末にPush通知を送る。
 * @returns 送信成功数
 */
export async function sendPushToStaff(
  staffIds: string[],
  payload: PushPayload
): Promise<number> {
  if (staffIds.length === 0) return 0;
  ensureConfigured();

  const supabase = getServiceClient();
  const { data, error } = await supabase
    .from("push_subscriptions")
    .select("*")
    .in("staff_id", staffIds);

  if (error) throw error;
  const subs = (data ?? []) as PushSubscriptionRow[];

  const body = JSON.stringify(payload);
  const staleIds: string[] = [];
  let sent = 0;

  await Promise.all(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          body
        );
        sent++;
      } catch (err: unknown) {
        const statusCode =
          typeof err === "object" && err !== null && "statusCode" in err
            ? (err as { statusCode?: number }).statusCode
            : undefined;
        // 410 Gone / 404 Not Found = 購読が無効。DBから消す。
        if (statusCode === 410 || statusCode === 404) {
          staleIds.push(sub.id);
        } else {
          console.error("push送信エラー:", statusCode, err);
        }
      }
    })
  );

  if (staleIds.length > 0) {
    await supabase.from("push_subscriptions").delete().in("id", staleIds);
  }

  return sent;
}
