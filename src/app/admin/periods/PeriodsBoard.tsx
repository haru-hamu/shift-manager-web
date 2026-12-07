"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button, Card, Badge, Input, Select, EmptyState } from "@/components/ui";
import { formatRangeLabel, formatDateLabel, addDays } from "@/lib/date";
import type { ShiftPeriod } from "@/lib/db";
import { CalendarRange, Printer, Trash2, Megaphone, Lock, SlidersHorizontal } from "lucide-react";

// 期間プリセット。selectで選ぶと開始・終了を自動で埋める。
type Preset = "next-month" | "next-first-half" | "next-second-half" | "this-second-half" | "custom";

function presetRange(preset: Preset): { start: string; end: string } | null {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth(); // 0-indexed
  const pad = (n: number) => String(n).padStart(2, "0");
  const lastDay = (yy: number, mm0: number) => new Date(yy, mm0 + 1, 0).getDate();

  switch (preset) {
    case "next-month": {
      const yy = m === 11 ? y + 1 : y;
      const mm = (m + 1) % 12;
      return {
        start: `${yy}-${pad(mm + 1)}-01`,
        end: `${yy}-${pad(mm + 1)}-${pad(lastDay(yy, mm))}`,
      };
    }
    case "next-first-half": {
      const yy = m === 11 ? y + 1 : y;
      const mm = (m + 1) % 12;
      return { start: `${yy}-${pad(mm + 1)}-01`, end: `${yy}-${pad(mm + 1)}-15` };
    }
    case "next-second-half": {
      const yy = m === 11 ? y + 1 : y;
      const mm = (m + 1) % 12;
      return {
        start: `${yy}-${pad(mm + 1)}-16`,
        end: `${yy}-${pad(mm + 1)}-${pad(lastDay(yy, mm))}`,
      };
    }
    case "this-second-half":
      return { start: `${y}-${pad(m + 1)}-16`, end: `${y}-${pad(m + 1)}-${pad(lastDay(y, m))}` };
    default:
      return null;
  }
}

const STATUS_LABEL: Record<ShiftPeriod["status"], { text: string; color: "orange" | "green" | "neutral" }> = {
  collecting: { text: "提出受付中", color: "orange" },
  adjusting: { text: "公開中・変更可能", color: "green" },
  final: { text: "確定", color: "neutral" },
};

export function PeriodsBoard({ periods }: { periods: ShiftPeriod[] }) {
  const router = useRouter();
  const [preset, setPreset] = useState<Preset>("next-month");
  const initial = useMemo(() => presetRange("next-month")!, []);
  const [start, setStart] = useState(initial.start);
  const [end, setEnd] = useState(initial.end);
  const [deadline, setDeadline] = useState(addDays(initial.start, -7));
  const [adjustUntil, setAdjustUntil] = useState(addDays(initial.start, -4));
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  function applyPreset(p: Preset) {
    setPreset(p);
    const r = presetRange(p);
    if (r) {
      setStart(r.start);
      setEnd(r.end);
      setDeadline(addDays(r.start, -7));
      setAdjustUntil(addDays(r.start, -4));
    }
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/admin/periods", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ startDate: start, endDate: end, deadline, adjustUntil }),
      });
      const data = await res.json();
      if (!res.ok) return setError(data.error ?? "作成に失敗しました");
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  async function patch(id: string, action: "publish" | "finalize", confirmMsg: string) {
    if (!confirm(confirmMsg)) return;
    const res = await fetch("/api/admin/periods", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      alert(data?.error ?? "操作に失敗しました");
    }
    router.refresh();
  }

  async function remove(id: string) {
    if (!confirm("この提出期間を削除します。提出済みの希望は残ります。よろしいですか？")) return;
    await fetch("/api/admin/periods", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <Card>
        <h2 className="mb-3 text-sm font-bold text-neutral-700">新しい提出期間を作る</h2>
        <form onSubmit={create} className="space-y-3">
          <Select label="範囲" value={preset} onChange={(e) => applyPreset(e.target.value as Preset)}>
            <option value="next-month">来月まるごと（1か月）</option>
            <option value="next-first-half">来月前半（1日〜15日）</option>
            <option value="next-second-half">来月後半（16日〜末日）</option>
            <option value="this-second-half">今月後半（16日〜末日）</option>
            <option value="custom">カスタム（自分で日付を選ぶ）</option>
          </Select>
          <div className="flex gap-3">
            <Input label="開始日" type="date" value={start}
              onChange={(e) => { setStart(e.target.value); setPreset("custom"); }} />
            <Input label="終了日" type="date" value={end}
              onChange={(e) => { setEnd(e.target.value); setPreset("custom"); }} />
          </div>
          <div className="flex gap-3">
            <Input label="提出の締切" type="date" value={deadline}
              hint="この日を過ぎると自動でシフトが組まれて公開されます"
              onChange={(e) => setDeadline(e.target.value)} />
            <Input label="変更可能期限" type="date" value={adjustUntil}
              hint="公開後、この日までスタッフの入れ替えなど調整ができます"
              onChange={(e) => setAdjustUntil(e.target.value)} />
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <Button type="submit" size="lg" disabled={loading} className="w-full">
            <CalendarRange size={20} />
            {loading ? "作成中…" : "この期間で募集を始める"}
          </Button>
        </form>
      </Card>

      {periods.length === 0 ? (
        <EmptyState
          icon={<CalendarRange size={40} strokeWidth={1.5} />}
          title="まだ提出期間がありません"
          hint="上のフォームから最初の期間を作ってください。"
        />
      ) : (
        <ul className="space-y-2">
          {periods.map((p) => {
            const st = STATUS_LABEL[p.status];
            return (
              <li key={p.id}>
                <Card className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-base font-semibold">
                      {formatRangeLabel(p.start_date, p.end_date)}
                    </span>
                    <Badge color={st.color}>{st.text}</Badge>
                  </div>
                  <div className="text-sm text-neutral-600">
                    {p.status === "collecting" && (
                      <>締切: {formatDateLabel(p.deadline)} ／ 締切後〜{formatDateLabel(p.adjust_until)} が変更可能期間</>
                    )}
                    {p.status === "adjusting" && (
                      <>{formatDateLabel(p.adjust_until)} まで調整できます。それを過ぎると自動で確定します。</>
                    )}
                    {p.status === "final" && <>確定済み。印刷して掲示してください。</>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {p.status === "collecting" && (
                      <>
                        <Button variant="secondary" onClick={() => patch(p.id, "publish", "締切を待たずに今すぐシフトを組んで公開します。よろしいですか？")}>
                          <Megaphone size={16} /> 今すぐ公開
                        </Button>
                        <Button variant="ghost" onClick={() => remove(p.id)}>
                          <Trash2 size={16} /> 削除
                        </Button>
                      </>
                    )}
                    {p.status === "adjusting" && (
                      <>
                        <Link href={`/admin/generate?period=${p.id}`}
                          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-neutral-100 px-4 text-sm font-semibold text-neutral-800 active:bg-neutral-200">
                          <SlidersHorizontal size={16} /> シフトを調整
                        </Link>
                        <Button variant="secondary" onClick={() => patch(p.id, "finalize", "この期間のシフトを確定します。以降は変更できない扱いになります。よろしいですか？")}>
                          <Lock size={16} /> 確定する
                        </Button>
                        <Link href={`/admin/print/${p.id}`}
                          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-neutral-100 px-4 text-sm font-semibold text-neutral-800 active:bg-neutral-200">
                          <Printer size={16} /> 印刷
                        </Link>
                      </>
                    )}
                    {p.status === "final" && (
                      <>
                        <Link href={`/admin/print/${p.id}`}
                          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#e8621f] px-4 text-sm font-semibold text-white active:bg-[#cf5316]">
                          <Printer size={16} /> 印刷する
                        </Link>
                        <Link href={`/admin/generate?period=${p.id}`}
                          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-neutral-100 px-4 text-sm font-semibold text-neutral-800 active:bg-neutral-200">
                          シフトを見る
                        </Link>
                      </>
                    )}
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
