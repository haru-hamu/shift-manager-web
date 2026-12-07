import { NextResponse } from "next/server";
import { getServiceClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth/session";
import { hashPin } from "@/lib/auth/password";
import type { Section, Staff, StaffSection } from "@/lib/db";

// GET /api/admin/staff  スタッフ一覧（対応セクション込み）＋全セクション
export async function GET() {
  const session = await requireAdmin();
  if (!session) return NextResponse.json({ error: "権限がありません" }, { status: 403 });

  const supabase = getServiceClient();
  const [staffRes, secRes, ssRes] = await Promise.all([
    supabase.from("staff").select("*").eq("store_id", session.storeId).order("staff_code"),
    supabase.from("sections").select("*").eq("store_id", session.storeId).order("sort_order"),
    supabase.from("staff_sections").select("*, staff!inner(store_id)").eq("staff.store_id", session.storeId),
  ]);

  const staff = (staffRes.data ?? []) as Staff[];
  const sections = (secRes.data ?? []) as Section[];
  const staffSections = (ssRes.data ?? []) as StaffSection[];

  const data = staff.map((s) => ({
    id: s.id,
    staff_code: s.staff_code,
    name: s.name,
    role: s.role,
    urgent_fill_opt_in: s.urgent_fill_opt_in,
    is_active: s.is_active,
    sections: staffSections
      .filter((ss) => ss.staff_id === s.id)
      .map((ss) => ({ section_id: ss.section_id, preferred: ss.preferred })),
  }));

  return NextResponse.json({ staff: data, sections });
}

// POST /api/admin/staff  { staffCode, name, role, pin, sectionIds[], preferredIds[] }
export async function POST(request: Request) {
  const session = await requireAdmin();
  if (!session) return NextResponse.json({ error: "権限がありません" }, { status: 403 });

  const b = await request.json().catch(() => null);
  if (!b?.staffCode || !b?.name || !/^\d{4}$/.test(b?.pin ?? "")) {
    return NextResponse.json(
      { error: "スタッフコード・名前・4桁PINは必須です" },
      { status: 400 }
    );
  }
  const role = b.role === "admin" ? "admin" : "staff";
  const supabase = getServiceClient();
  const pinHash = await hashPin(b.pin);

  const { data: staff, error } = await supabase
    .from("staff")
    .insert({
      store_id: session.storeId,
      staff_code: b.staffCode,
      name: b.name,
      role,
      pin_hash: pinHash,
    })
    .select()
    .single<Staff>();
  if (error) {
    const msg = error.code === "23505" ? "そのスタッフコードは既に使われています" : error.message;
    return NextResponse.json({ error: msg }, { status: 400 });
  }

  const sectionIds: string[] = b.sectionIds ?? [];
  const preferredIds: string[] = b.preferredIds ?? [];
  if (sectionIds.length > 0) {
    await supabase.from("staff_sections").insert(
      sectionIds.map((sid) => ({
        staff_id: staff.id,
        section_id: sid,
        preferred: preferredIds.includes(sid),
      }))
    );
  }

  return NextResponse.json({ success: true, staffId: staff.id });
}

// PATCH /api/admin/staff  { staffId, resetPin?, role?, sectionIds?, preferredIds? }
export async function PATCH(request: Request) {
  const session = await requireAdmin();
  if (!session) return NextResponse.json({ error: "権限がありません" }, { status: 403 });

  const b = await request.json().catch(() => null);
  if (!b?.staffId) return NextResponse.json({ error: "staffId が必要" }, { status: 400 });
  const supabase = getServiceClient();

  // 対象が自店舗のスタッフか確認
  const { data: target } = await supabase
    .from("staff")
    .select("id, store_id")
    .eq("id", b.staffId)
    .maybeSingle<Pick<Staff, "id" | "store_id">>();
  if (!target || target.store_id !== session.storeId) {
    return NextResponse.json({ error: "対象が見つかりません" }, { status: 404 });
  }

  const update: Record<string, unknown> = {};
  if (b.role === "admin" || b.role === "staff") update.role = b.role;
  if (/^\d{4}$/.test(b.resetPin ?? "")) update.pin_hash = await hashPin(b.resetPin);
  if (Object.keys(update).length > 0) {
    await supabase.from("staff").update(update).eq("id", b.staffId);
  }

  // セクション更新（指定があれば全置換）
  if (Array.isArray(b.sectionIds)) {
    await supabase.from("staff_sections").delete().eq("staff_id", b.staffId);
    if (b.sectionIds.length > 0) {
      const preferredIds: string[] = b.preferredIds ?? [];
      await supabase.from("staff_sections").insert(
        b.sectionIds.map((sid: string) => ({
          staff_id: b.staffId,
          section_id: sid,
          preferred: preferredIds.includes(sid),
        }))
      );
    }
  }

  return NextResponse.json({ success: true });
}

// DELETE /api/admin/staff  { staffId }
export async function DELETE(request: Request) {
  const session = await requireAdmin();
  if (!session) return NextResponse.json({ error: "権限がありません" }, { status: 403 });

  const b = await request.json().catch(() => null);
  if (!b?.staffId) return NextResponse.json({ error: "staffId が必要" }, { status: 400 });
  if (b.staffId === session.staffId) {
    return NextResponse.json({ error: "自分自身は削除できません" }, { status: 400 });
  }

  const supabase = getServiceClient();
  const { error } = await supabase
    .from("staff")
    .delete()
    .eq("id", b.staffId)
    .eq("store_id", session.storeId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
