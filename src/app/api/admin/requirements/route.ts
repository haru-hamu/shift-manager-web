import { NextResponse } from "next/server";
import { getServiceClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth/session";
import type { Section, ShiftTemplate, ShiftOverride } from "@/lib/db";

// GET /api/admin/requirements  セクション・テンプレート・上書きを返す
export async function GET() {
  const session = await requireAdmin();
  if (!session) return NextResponse.json({ error: "権限がありません" }, { status: 403 });

  const supabase = getServiceClient();
  const [sections, templates, overrides] = await Promise.all([
    supabase.from("sections").select("*").eq("store_id", session.storeId).order("sort_order"),
    supabase.from("shift_templates").select("*").eq("store_id", session.storeId).order("weekday"),
    supabase.from("shift_overrides").select("*").eq("store_id", session.storeId).order("date"),
  ]);

  return NextResponse.json({
    sections: (sections.data ?? []) as Section[],
    templates: (templates.data ?? []) as ShiftTemplate[],
    overrides: (overrides.data ?? []) as ShiftOverride[],
  });
}

// POST /api/admin/requirements
//   template: { kind:'template', sectionId, weekday, startTime, endTime, requiredCount }
//   override: { kind:'override', sectionId, date, startTime, endTime, requiredCount }
export async function POST(request: Request) {
  const session = await requireAdmin();
  if (!session) return NextResponse.json({ error: "権限がありません" }, { status: 403 });

  const b = await request.json().catch(() => null);
  if (!b?.sectionId || !b?.startTime || !b?.endTime || b?.requiredCount == null) {
    return NextResponse.json({ error: "入力が不足しています" }, { status: 400 });
  }
  const supabase = getServiceClient();

  if (b.kind === "template") {
    if (b.weekday == null) {
      return NextResponse.json({ error: "曜日を指定してください" }, { status: 400 });
    }
    const { error } = await supabase.from("shift_templates").insert({
      store_id: session.storeId,
      section_id: b.sectionId,
      weekday: b.weekday,
      start_time: b.startTime,
      end_time: b.endTime,
      required_count: b.requiredCount,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  } else if (b.kind === "override") {
    if (!b.date) return NextResponse.json({ error: "日付を指定してください" }, { status: 400 });
    const { error } = await supabase.from("shift_overrides").upsert(
      {
        store_id: session.storeId,
        section_id: b.sectionId,
        date: b.date,
        start_time: b.startTime,
        end_time: b.endTime,
        required_count: b.requiredCount,
      },
      { onConflict: "store_id,section_id,date,start_time,end_time" }
    );
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  } else {
    return NextResponse.json({ error: "kind が不正です" }, { status: 400 });
  }

  return NextResponse.json({ success: true });
}

// DELETE /api/admin/requirements  { kind:'template'|'override', id }
export async function DELETE(request: Request) {
  const session = await requireAdmin();
  if (!session) return NextResponse.json({ error: "権限がありません" }, { status: 403 });

  const b = await request.json().catch(() => null);
  if (!b?.id || !b?.kind) return NextResponse.json({ error: "id/kind が必要" }, { status: 400 });

  const table = b.kind === "template" ? "shift_templates" : "shift_overrides";
  const supabase = getServiceClient();
  const { error } = await supabase
    .from(table)
    .delete()
    .eq("id", b.id)
    .eq("store_id", session.storeId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
