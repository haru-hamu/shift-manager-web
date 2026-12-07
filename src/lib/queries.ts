import "server-only";
import { getServiceClient } from "@/lib/supabase/server";
import type { Section, Shift, ShiftAssignment, Staff, Store } from "@/lib/db";

// サーバー側の共通データ取得ヘルパー。

export async function getStore(storeId: string): Promise<Store | null> {
  const supabase = getServiceClient();
  const { data } = await supabase.from("stores").select("*").eq("id", storeId).single();
  return (data as Store) ?? null;
}

export interface ShiftWithSection extends Shift {
  section_name: string;
}

export async function getSections(storeId: string): Promise<Section[]> {
  const supabase = getServiceClient();
  const { data } = await supabase
    .from("sections")
    .select("*")
    .eq("store_id", storeId)
    .order("sort_order");
  return (data ?? []) as Section[];
}

export async function getStaffList(storeId: string): Promise<Staff[]> {
  const supabase = getServiceClient();
  const { data } = await supabase
    .from("staff")
    .select("*")
    .eq("store_id", storeId)
    .order("staff_code");
  return (data ?? []) as Staff[];
}

/** 特定スタッフの確定シフト（指定範囲） */
export async function getStaffConfirmedShifts(
  staffId: string,
  from: string,
  to: string
): Promise<ShiftWithSection[]> {
  const supabase = getServiceClient();
  const { data: assigns } = await supabase
    .from("shift_assignments")
    .select("shift_id")
    .eq("staff_id", staffId);
  const shiftIds = (assigns ?? []).map((a: { shift_id: string }) => a.shift_id);
  if (shiftIds.length === 0) return [];

  const { data: shifts } = await supabase
    .from("shifts")
    .select("*, sections(name)")
    .in("id", shiftIds)
    .gte("date", from)
    .lte("date", to)
    .neq("status", "cancelled")
    .order("date")
    .order("start_time");

  return (shifts ?? []).map(
    (s: Shift & { sections: { name: string } | null }) => ({
      ...s,
      section_name: s.sections?.name ?? "",
    })
  );
}

/** 店舗の指定月シフト＋割当（管理者ビュー用） */
export interface ShiftDetail extends ShiftWithSection {
  assignments: { staff_id: string; staff_name: string; assigned_via: string }[];
}

export async function getStoreShifts(
  storeId: string,
  from: string,
  to: string
): Promise<ShiftDetail[]> {
  const supabase = getServiceClient();
  const { data: shifts } = await supabase
    .from("shifts")
    .select("*, sections(name)")
    .eq("store_id", storeId)
    .gte("date", from)
    .lte("date", to)
    .order("date")
    .order("start_time");

  const shiftRows = (shifts ?? []) as (Shift & {
    sections: { name: string } | null;
  })[];
  if (shiftRows.length === 0) return [];

  const shiftIds = shiftRows.map((s) => s.id);
  const { data: assigns } = await supabase
    .from("shift_assignments")
    .select("*, staff(name)")
    .in("shift_id", shiftIds);

  const byShift = new Map<
    string,
    { staff_id: string; staff_name: string; assigned_via: string }[]
  >();
  for (const a of (assigns ?? []) as (ShiftAssignment & {
    staff: { name: string } | null;
  })[]) {
    const list = byShift.get(a.shift_id) ?? [];
    list.push({
      staff_id: a.staff_id,
      staff_name: a.staff?.name ?? "",
      assigned_via: a.assigned_via,
    });
    byShift.set(a.shift_id, list);
  }

  return shiftRows.map((s) => ({
    ...s,
    section_name: s.sections?.name ?? "",
    assignments: byShift.get(s.id) ?? [],
  }));
}
