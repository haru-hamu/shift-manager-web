/**
 * デモ用シードスクリプト。
 * 実行: npm run seed
 * .env.local の NEXT_PUBLIC_SUPABASE_URL と SUPABASE_SERVICE_ROLE_KEY を使う。
 *
 * 冪等: store_code / staff_code などの unique 制約で upsert するので、
 * 何度実行しても重複しない。
 */
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import bcrypt from "bcryptjs";

config({ path: ".env.local" });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY が未設定です (.env.local)");
  process.exit(1);
}

const supabase = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const STORE_CODE = "DEMO01";
const DEFAULT_PIN = "1234";

async function main() {
  const pinHash = await bcrypt.hash(DEFAULT_PIN, 10);

  // --- 店舗 ---
  const { data: store, error: storeErr } = await supabase
    .from("stores")
    .upsert(
      {
        store_code: STORE_CODE,
        name: "デモ店",
        open_time: "11:00",
        close_time: "23:00",
        closed_weekday: null,
      },
      { onConflict: "store_code" }
    )
    .select()
    .single();
  if (storeErr) throw storeErr;
  const storeId = store.id;
  console.log("店舗:", store.name, storeId);

  // --- 店舗設定 ---
  const { error: settingsErr } = await supabase.from("store_settings").upsert(
    {
      store_id: storeId,
      cycle_type: "monthly",
      deadline_day_of_month: 20,
      reminder_day_of_month: 15,
      submission_opens_day: 1,
    },
    { onConflict: "store_id" }
  );
  if (settingsErr) throw settingsErr;

  // --- セクション ---
  const sectionNames = ["ホール", "キッチン"];
  const sectionIds: Record<string, string> = {};
  for (let i = 0; i < sectionNames.length; i++) {
    const { data: sec, error } = await supabase
      .from("sections")
      .upsert(
        { store_id: storeId, name: sectionNames[i], sort_order: i },
        { onConflict: "store_id,name" }
      )
      .select()
      .single();
    if (error) throw error;
    sectionIds[sectionNames[i]] = sec.id;
  }
  console.log("セクション:", sectionIds);

  // --- スタッフ3人 ---
  const staffDefs = [
    { staff_code: "001", name: "店長ミドリ", role: "admin", opt_in: false, sections: ["ホール", "キッチン"], preferred: ["ホール"] },
    { staff_code: "002", name: "田中ハル", role: "staff", opt_in: true, sections: ["ホール", "キッチン"], preferred: ["ホール"] },
    { staff_code: "003", name: "佐藤リク", role: "staff", opt_in: false, sections: ["キッチン"], preferred: ["キッチン"] },
  ];

  for (const s of staffDefs) {
    const { data: staff, error } = await supabase
      .from("staff")
      .upsert(
        {
          store_id: storeId,
          staff_code: s.staff_code,
          name: s.name,
          role: s.role,
          pin_hash: pinHash,
          urgent_fill_opt_in: s.opt_in,
          is_active: true,
        },
        { onConflict: "store_id,staff_code" }
      )
      .select()
      .single();
    if (error) throw error;

    // staff_sections
    for (const secName of s.sections) {
      const { error: ssErr } = await supabase.from("staff_sections").upsert(
        {
          staff_id: staff.id,
          section_id: sectionIds[secName],
          preferred: s.preferred.includes(secName),
        },
        { onConflict: "staff_id,section_id" }
      );
      if (ssErr) throw ssErr;
    }
    console.log("スタッフ:", s.staff_code, s.name, `(${s.role})`);
  }

  // --- シフトテンプレート（平日=月〜金 ホール2人/キッチン1人、10:00-18:00）---
  // 既存テンプレを一旦消して入れ直す（この店舗分のみ）
  await supabase.from("shift_templates").delete().eq("store_id", storeId);
  const templates: {
    store_id: string;
    section_id: string;
    weekday: number;
    start_time: string;
    end_time: string;
    required_count: number;
  }[] = [];
  for (let wd = 1; wd <= 5; wd++) {
    templates.push({
      store_id: storeId,
      section_id: sectionIds["ホール"],
      weekday: wd,
      start_time: "10:00",
      end_time: "18:00",
      required_count: 2,
    });
    templates.push({
      store_id: storeId,
      section_id: sectionIds["キッチン"],
      weekday: wd,
      start_time: "10:00",
      end_time: "18:00",
      required_count: 1,
    });
  }
  const { error: tmplErr } = await supabase.from("shift_templates").insert(templates);
  if (tmplErr) throw tmplErr;
  console.log("テンプレート:", templates.length, "件");

  console.log("\n✅ シード完了。ログイン情報:");
  console.log(`  店舗コード: ${STORE_CODE}`);
  console.log(`  管理者:     staffコード 001 / PIN ${DEFAULT_PIN}`);
  console.log(`  スタッフ:   staffコード 002 (緊急ON) / 003 (緊急OFF) / PIN ${DEFAULT_PIN}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
