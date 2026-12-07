import "server-only";
import { getServiceClient } from "@/lib/supabase/server";
import { daysInRange, weekdayOf } from "@/lib/date";
import {
  generateAssignments,
  type Requirement,
  type AvailabilityInput,
  type StaffInput,
} from "@/lib/shifts/generate";
import type {
  ShiftTemplate,
  ShiftOverride,
  Availability,
  Staff,
  StaffSection,
} from "@/lib/db";

export interface RunSummary {
  requirements: number;
  assignments: number;
  filled: number;
  open: number;
}

/**
 * 指定範囲のシフトを自動生成する（テンプレート＋上書き → 希望突き合わせ → 割当）。
 * 既存の非緊急シフトはこの範囲について作り直す（緊急枠は保持）。
 * 希望は kind='ok'（出れる）だけを使う。'flexible'（出れるけど調整OK）は
 * 自動では割り当てず、不足時に店長が連絡する候補として残す。
 */
export async function runGeneration(
  storeId: string,
  from: string,
  to: string
): Promise<RunSummary> {
  const supabase = getServiceClient();

  const [templatesRes, overridesRes, availRes, staffRes, staffSecRes] =
    await Promise.all([
      supabase.from("shift_templates").select("*").eq("store_id", storeId),
      supabase
        .from("shift_overrides")
        .select("*")
        .eq("store_id", storeId)
        .gte("date", from)
        .lte("date", to),
      supabase
        .from("availability")
        .select("*")
        .eq("store_id", storeId)
        .eq("kind", "ok")
        .gte("date", from)
        .lte("date", to),
      supabase.from("staff").select("*").eq("store_id", storeId).eq("is_active", true),
      supabase
        .from("staff_sections")
        .select("*, staff!inner(store_id)")
        .eq("staff.store_id", storeId),
    ]);

  const templates = (templatesRes.data ?? []) as ShiftTemplate[];
  const overrides = (overridesRes.data ?? []) as ShiftOverride[];
  const availability = (availRes.data ?? []) as Availability[];
  const staffList = (staffRes.data ?? []) as Staff[];
  const staffSections = (staffSecRes.data ?? []) as StaffSection[];

  // --- 必要枠の解決（override がある日×セクションは template より優先） ---
  const requirements: Requirement[] = [];
  const overrideKey = (date: string, sectionId: string) => `${date}|${sectionId}`;
  const overriddenSections = new Set(
    overrides.map((o) => overrideKey(o.date, o.section_id))
  );

  for (const date of daysInRange(from, to)) {
    const wd = weekdayOf(date);
    for (const t of templates) {
      if (t.weekday !== wd) continue;
      if (overriddenSections.has(overrideKey(date, t.section_id))) continue;
      if (t.required_count <= 0) continue;
      requirements.push({
        key: `${date}|${t.section_id}|${t.start_time}|${t.end_time}`,
        sectionId: t.section_id,
        date,
        startTime: t.start_time,
        endTime: t.end_time,
        requiredCount: t.required_count,
      });
    }
  }
  for (const o of overrides) {
    if (o.required_count <= 0) continue; // 0=その日は不要
    requirements.push({
      key: `${o.date}|${o.section_id}|${o.start_time}|${o.end_time}`,
      sectionId: o.section_id,
      date: o.date,
      startTime: o.start_time,
      endTime: o.end_time,
      requiredCount: o.required_count,
    });
  }

  // --- アルゴリズム入力の構築 ---
  const availInput: AvailabilityInput[] = availability.map((a) => ({
    staffId: a.staff_id,
    date: a.date,
    startTime: a.start_time,
    endTime: a.end_time,
    submittedAt: a.submitted_at,
  }));

  const secByStaff = new Map<string, StaffSection[]>();
  for (const ss of staffSections) {
    const list = secByStaff.get(ss.staff_id) ?? [];
    list.push(ss);
    secByStaff.set(ss.staff_id, list);
  }
  const staffInput: StaffInput[] = staffList.map((s) => {
    const secs = secByStaff.get(s.id) ?? [];
    return {
      staffId: s.id,
      sectionIds: new Set(secs.map((x) => x.section_id)),
      preferredSectionIds: new Set(
        secs.filter((x) => x.preferred).map((x) => x.section_id)
      ),
    };
  });

  const result = generateAssignments(requirements, availInput, staffInput);

  // --- DB書き込み ---
  await supabase
    .from("shifts")
    .delete()
    .eq("store_id", storeId)
    .eq("is_urgent", false)
    .gte("date", from)
    .lte("date", to);

  const outcomeByKey = new Map(result.outcomes.map((o) => [o.requirementKey, o]));

  const shiftRows = requirements.map((r) => {
    const outcome = outcomeByKey.get(r.key);
    return {
      store_id: storeId,
      section_id: r.sectionId,
      date: r.date,
      start_time: r.startTime,
      end_time: r.endTime,
      required_count: r.requiredCount,
      status: outcome?.filled ? "filled" : "open",
      is_urgent: false,
    };
  });

  let insertedShifts: {
    id: string;
    date: string;
    section_id: string;
    start_time: string;
    end_time: string;
  }[] = [];
  if (shiftRows.length > 0) {
    const { data, error } = await supabase
      .from("shifts")
      .insert(shiftRows)
      .select("id, date, section_id, start_time, end_time");
    if (error) throw new Error(error.message);
    insertedShifts = data ?? [];
  }

  const shiftIdByKey = new Map<string, string>();
  for (const s of insertedShifts) {
    shiftIdByKey.set(`${s.date}|${s.section_id}|${s.start_time}|${s.end_time}`, s.id);
  }

  const assignmentRows = result.assignments
    .map((a) => {
      const shiftId = shiftIdByKey.get(a.requirementKey);
      if (!shiftId) return null;
      return { shift_id: shiftId, staff_id: a.staffId, assigned_via: "auto" };
    })
    .filter(
      (x): x is { shift_id: string; staff_id: string; assigned_via: string } =>
        x !== null
    );

  if (assignmentRows.length > 0) {
    const { error } = await supabase.from("shift_assignments").insert(assignmentRows);
    if (error) throw new Error(error.message);
  }

  const filled = result.outcomes.filter((o) => o.filled).length;
  return {
    requirements: requirements.length,
    assignments: assignmentRows.length,
    filled,
    open: result.outcomes.length - filled,
  };
}
