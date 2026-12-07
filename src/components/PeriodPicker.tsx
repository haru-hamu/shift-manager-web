"use client";

import { useRouter, usePathname } from "next/navigation";
import { formatRangeLabel } from "@/lib/date";
import type { ShiftPeriod } from "@/lib/db";

const STATUS_TEXT: Record<ShiftPeriod["status"], string> = {
  collecting: "提出受付中",
  adjusting: "公開中",
  final: "確定",
};

export function PeriodPicker({
  periods,
  selectedId,
}: {
  periods: ShiftPeriod[];
  selectedId: string;
}) {
  const router = useRouter();
  const pathname = usePathname();

  return (
    <div className="flex items-center gap-2">
      <label className="shrink-0 text-sm text-neutral-600">対象期間</label>
      <select
        value={selectedId}
        onChange={(e) => router.push(`${pathname}?period=${e.target.value}`)}
        className="h-11 w-full rounded-xl border border-neutral-300 bg-white px-3 text-sm"
      >
        {periods.map((p) => (
          <option key={p.id} value={p.id}>
            {formatRangeLabel(p.start_date, p.end_date)}（{STATUS_TEXT[p.status]}）
          </option>
        ))}
      </select>
    </div>
  );
}
