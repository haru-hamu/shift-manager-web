// シフト自動生成アルゴリズム（純粋関数・DBに依存しない・単体テスト可能）。
//
// v1のバグ: 提出された希望シフトを必要人数チェックなしに全て「確定」にコピーしていた。
// v2: 必要枠(required_count)を尊重し、対応可セクション・時間帯カバー・重複回避を満たす
//     候補を優先順位付けして required_count まで割り当てる貪欲法。

export interface Requirement {
  /** 必要枠を一意に識別するキー（呼び出し側で date|section|start|end 等を渡す） */
  key: string;
  sectionId: string;
  date: string; // "YYYY-MM-DD"
  startTime: string; // "HH:MM" or "HH:MM:SS"
  endTime: string;
  requiredCount: number;
}

export interface AvailabilityInput {
  staffId: string;
  date: string;
  startTime: string;
  endTime: string;
  /** 早い者勝ちのタイブレーク用（ISO文字列など、小さいほど先） */
  submittedAt?: string;
}

export interface StaffInput {
  staffId: string;
  /** このスタッフが対応可能なセクションID */
  sectionIds: Set<string>;
  /** 得意セクションID（sectionIds の部分集合） */
  preferredSectionIds: Set<string>;
}

export interface AssignmentResult {
  requirementKey: string;
  staffId: string;
}

export interface RequirementOutcome {
  requirementKey: string;
  requiredCount: number;
  assignedCount: number;
  filled: boolean;
}

export interface GenerationResult {
  assignments: AssignmentResult[];
  outcomes: RequirementOutcome[];
  /** 提出したが割り当てられなかったスタッフ×日付（管理者に「余った希望」として見せる用） */
  unusedAvailability: { staffId: string; date: string }[];
}

function toMinutes(t: string): number {
  const [h, m] = t.split(":");
  return parseInt(h, 10) * 60 + parseInt(m, 10);
}

/** avail が req の時間帯を完全にカバーしているか（同日前提） */
function covers(avail: AvailabilityInput, req: Requirement): boolean {
  return (
    avail.date === req.date &&
    toMinutes(avail.startTime) <= toMinutes(req.startTime) &&
    toMinutes(avail.endTime) >= toMinutes(req.endTime)
  );
}

function overlaps(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string
): boolean {
  return toMinutes(aStart) < toMinutes(bEnd) && toMinutes(bStart) < toMinutes(aEnd);
}

export function generateAssignments(
  requirements: Requirement[],
  availability: AvailabilityInput[],
  staff: StaffInput[]
): GenerationResult {
  const staffById = new Map<string, StaffInput>();
  for (const s of staff) staffById.set(s.staffId, s);

  // スタッフごとの今回割り当て済み時間帯（同日重複チェック用）
  const assignedSlots = new Map<string, { date: string; start: string; end: string }[]>();
  // スタッフごとの今回割当数（公平性用）
  const assignedCount = new Map<string, number>();
  // 割り当てに使われた希望（staffId|date）
  const usedAvailability = new Set<string>();

  const assignments: AssignmentResult[] = [];
  const outcomes: RequirementOutcome[] = [];

  // 決定的な順序に整列（日付→セクション→開始時刻）
  const sortedReqs = [...requirements].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    if (a.sectionId !== b.sectionId) return a.sectionId < b.sectionId ? -1 : 1;
    return toMinutes(a.startTime) - toMinutes(b.startTime);
  });

  for (const req of sortedReqs) {
    // 候補: そのセクション対応可 & 時間帯カバー & 同日重複なし
    const candidates = availability.filter((av) => {
      const s = staffById.get(av.staffId);
      if (!s) return false;
      if (!s.sectionIds.has(req.sectionId)) return false;
      if (!covers(av, req)) return false;
      const slots = assignedSlots.get(av.staffId) ?? [];
      const conflict = slots.some(
        (slot) =>
          slot.date === req.date &&
          overlaps(slot.start, slot.end, req.startTime, req.endTime)
      );
      return !conflict;
    });

    // 重複スタッフを排除（同一スタッフが複数の希望行を出しているケース）
    const seen = new Set<string>();
    const uniqueCandidates: AvailabilityInput[] = [];
    for (const c of candidates) {
      if (seen.has(c.staffId)) continue;
      seen.add(c.staffId);
      uniqueCandidates.push(c);
    }

    // 優先順位: ①得意セクション優先 ②今回割当が少ない順 ③提出が早い順
    uniqueCandidates.sort((a, b) => {
      const sa = staffById.get(a.staffId)!;
      const sb = staffById.get(b.staffId)!;
      const prefA = sa.preferredSectionIds.has(req.sectionId) ? 0 : 1;
      const prefB = sb.preferredSectionIds.has(req.sectionId) ? 0 : 1;
      if (prefA !== prefB) return prefA - prefB;

      const cntA = assignedCount.get(a.staffId) ?? 0;
      const cntB = assignedCount.get(b.staffId) ?? 0;
      if (cntA !== cntB) return cntA - cntB;

      const subA = a.submittedAt ?? "";
      const subB = b.submittedAt ?? "";
      if (subA !== subB) return subA < subB ? -1 : 1;
      return a.staffId < b.staffId ? -1 : 1;
    });

    let assigned = 0;
    for (const c of uniqueCandidates) {
      if (assigned >= req.requiredCount) break;
      assignments.push({ requirementKey: req.key, staffId: c.staffId });
      assigned++;

      const slots = assignedSlots.get(c.staffId) ?? [];
      slots.push({ date: req.date, start: req.startTime, end: req.endTime });
      assignedSlots.set(c.staffId, slots);
      assignedCount.set(c.staffId, (assignedCount.get(c.staffId) ?? 0) + 1);
      usedAvailability.add(`${c.staffId}|${req.date}`);
    }

    outcomes.push({
      requirementKey: req.key,
      requiredCount: req.requiredCount,
      assignedCount: assigned,
      filled: assigned >= req.requiredCount,
    });
  }

  // 使われなかった希望
  const unusedSet = new Set<string>();
  for (const av of availability) {
    const key = `${av.staffId}|${av.date}`;
    if (!usedAvailability.has(key)) unusedSet.add(key);
  }
  const unusedAvailability = [...unusedSet].map((k) => {
    const [staffId, date] = k.split("|");
    return { staffId, date };
  });

  return { assignments, outcomes, unusedAvailability };
}
