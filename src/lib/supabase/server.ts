import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// service_role キーを使うサーバー専用クライアント。
// "server-only" により、うっかりクライアントコンポーネントから import すると
// ビルド時にエラーになる（service_role キーの漏洩を防ぐ）。

let cached: SupabaseClient | null = null;

export function getServiceClient(): SupabaseClient {
  if (cached) return cached;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error(
      "Supabase の環境変数が設定されていません。.env.local に NEXT_PUBLIC_SUPABASE_URL と SUPABASE_SERVICE_ROLE_KEY を設定してください。"
    );
  }

  cached = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return cached;
}
