"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Button, Input, Card, Badge, EmptyState } from "@/components/ui";
import {
  formatDateLabel,
  formatRangeLabel,
  daysInRange,
  weekdayOf,
  shortTime,
  WEEKDAY_LABELS,
  todayStr,
} from "@/lib/date";
import type { Availability, AvailabilityKind, ShiftPeriod } from "@/lib/db";
import { CalendarPlus, Circle, Triangle, X as XIcon, Trash2 } from "lucide-react";

// 希望の3状態の見た目定義
const KIND_META: Record<
  AvailabilityKind,
  { label: string; short: string; cell: string; desc: string }
> = {
  ok: {
    label: "出れる",
    short: "○",
    cell: "bg-emerald-100 text-emerald-700 border-emerald-300",
    desc: "この時間なら出勤できる",
  },
  flexible: {
    label: "出れるけど調整OK",
    short: "△",
    cell: "bg-amber-100 text-amber-700 border-amber-300",
    desc: "出れるが、シフト回数の調整で外されてもいい。人が足りない時に声がかかる",
  },
  ng: {
    label: "予定あり",
    short: "×",
    cell: "bg-neutral-200 text-neutral-500 border-neutral-300",
    desc: "この日は出勤できない",
  },
};

export default function AvailabilityPage() {
  const [periods, setPeriods] = useState<ShiftPeriod[] | null>(null);
  const [periodId, setPeriodId] = useState<string>("");
  const [rows, setRows] = useState<Map<string, Availability>>(new Map());
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [kind, setKind] = useState<AvailabilityKind>("ok");
  const [startTime, setStartTime] = useState("10:00");
  const [endTime, setEndTime] = useState("18:00");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  // 提出・修正できる期間（受付中 or 公開中）だけを対象にする
  const editablePeriods = useMemo(
    () =>
      (periods ?? [])
        .filter((p) => p.status !== "final")
        .sort((a, b) => (a.start_date < b.start_date ? -1 : 1)),
    [periods]
  );
  const period = editablePeriods.find((p) => p.id === periodId) ?? editablePeriods[0];

  useEffect(() => {
    fetch("/api/periods")
      .then((r) => r.json())
      .then((d) => setPeriods(d.data ?? []));
  }, []);

  const load = useCallback(async () => {
    if (!period) return;
    const res = await fetch(
      `/api/availability?from=${period.start_date}&to=${period.end_date}`
    );
    if (res.ok) {
      const data = (await res.json()).data as Availability[];
      const map = new Map<string, Availability>();
      for (const r of data) map.set(r.date, r); // 1日1エントリ運用
      setRows(map);
    }
  }, [period]);

  useEffect(() => {
    load();
  }, [load]);

  function selectDate(date: string) {
    setSelectedDate(date);
    setError("");
    const existing = rows.get(date);
    if (existing) {
      setKind(existing.kind);
      if (existing.kind !== "ng") {
        setStartTime(shortTime(existing.start_time));
        setEndTime(shortTime(existing.end_time));
      }
      setNote(existing.note ?? "");
    } else {
      setNote("");
    }
  }

  async function save() {
    if (!selectedDate) return;
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/availability", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: selectedDate,
          kind,
          startTime: kind === "ng" ? undefined : startTime,
          endTime: kind === "ng" ? undefined : endTime,
          note: note || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) return setError(data.error ?? "保存に失敗しました");
      await load();
      setSelectedDate(""); // 保存したら閉じて次の日を選びやすく
    } finally {
      setSaving(false);
    }
  }

  async function removeDay() {
    if (!selectedDate) return;
    await fetch("/api/availability", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date: selectedDate }),
    });
    await load();
    setSelectedDate("");
  }

  if (periods === null) {
    return <p className="py-10 text-center text-sm text-neutral-400">読み込み中…</p>;
  }

  if (!period) {
    return (
      <div className="space-y-4">
        <h1 className="text-lg font-bold">希望を出す</h1>
        <EmptyState
          icon={<CalendarPlus size={40} strokeWidth={1.5} />}
          title="今は提出できる期間がありません"
          hint="店長が次の提出期間を作ると、ここから希望を出せるようになります。"
        />
      </div>
    );
  }

  // カレンダーを月ごとに分けて描画
  const days = daysInRange(period.start_date, period.end_date);
  const byMonth = new Map<string, string[]>();
  for (const d of days) {
    const m = d.slice(0, 7);
    const list = byMonth.get(m) ?? [];
    list.push(d);
    byMonth.set(m, list);
  }
  const today = todayStr();
  const submittedCount = days.filter((d) => rows.has(d)).length;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-bold">希望を出す</h1>
        <p className="mt-0.5 text-sm text-neutral-500">
          日付をタップして ○（出れる）／△（調整OK）／×（予定あり）を選んでください。
        </p>
      </div>

      {editablePeriods.length > 1 && (
        <select
          value={period.id}
          onChange={(e) => {
            setPeriodId(e.target.value);
            setSelectedDate("");
          }}
          className="h-11 w-full rounded-xl border border-neutral-300 bg-white px-3 text-sm"
        >
          {editablePeriods.map((p) => (
            <option key={p.id} value={p.id}>
              {formatRangeLabel(p.start_date, p.end_date)}
              {p.status === "collecting" ? "（受付中）" : "（公開済み・修正可）"}
            </option>
          ))}
        </select>
      )}

      {period.status === "collecting" ? (
        <p className="rounded-xl bg-orange-50 px-3 py-2 text-sm text-orange-700">
          締切: <b>{formatDateLabel(period.deadline)}</b> ／ ここまでに出した希望をもとにシフトが組まれます（提出済み: {submittedCount}/{days.length}日）
        </p>
      ) : (
        <p className="rounded-xl bg-sky-50 px-3 py-2 text-sm text-sky-700">
          シフトは公開済みです。<b>{formatDateLabel(period.adjust_until)}</b> までは希望を修正できます（修正は店長に伝わり、シフトが調整されることがあります）。
        </p>
      )}

      {[...byMonth.entries()].map(([month, monthDays]) => {
        const [y, m] = month.split("-").map(Number);
        const firstWd = weekdayOf(monthDays[0]);
        return (
          <Card key={month} className="!p-3">
            <h3 className="mb-2 text-sm font-bold text-neutral-700">
              {y}年{m}月
            </h3>
            <div className="grid grid-cols-7 gap-1 text-center">
              {WEEKDAY_LABELS.map((w, i) => (
                <span
                  key={w}
                  className={`text-[11px] font-medium ${
                    i === 0 ? "text-red-400" : i === 6 ? "text-sky-400" : "text-neutral-400"
                  }`}
                >
                  {w}
                </span>
              ))}
              {Array.from({ length: firstWd }).map((_, i) => (
                <span key={`pad-${i}`} />
              ))}
              {monthDays.map((d) => {
                const row = rows.get(d);
                const meta = row ? KIND_META[row.kind] : null;
                const isSelected = selectedDate === d;
                const isPast = d < today;
                return (
                  <button
                    key={d}
                    onClick={() => selectDate(d)}
                    disabled={isPast}
                    className={`flex min-h-[52px] flex-col items-center justify-center rounded-lg border text-sm transition-colors disabled:opacity-40 ${
                      isSelected
                        ? "border-[#e8621f] ring-2 ring-[#e8621f]/40"
                        : meta
                          ? meta.cell
                          : "border-neutral-200 bg-white"
                    } ${meta && !isSelected ? meta.cell : ""}`}
                  >
                    <span className="font-semibold">{Number(d.slice(8))}</span>
                    <span className="text-xs leading-none">
                      {meta ? meta.short : " "}
                    </span>
                  </button>
                );
              })}
            </div>
          </Card>
        );
      })}

      {selectedDate && (
        <Card className="space-y-3 border-[#e8621f]/40">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold">{formatDateLabel(selectedDate)}</h3>
            {rows.has(selectedDate) && (
              <button
                onClick={removeDay}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2 text-xs text-neutral-400 active:bg-red-50 active:text-red-600"
              >
                <Trash2 size={14} /> この日の希望を消す
              </button>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { k: "ok" as const, icon: Circle },
                { k: "flexible" as const, icon: Triangle },
                { k: "ng" as const, icon: XIcon },
              ]
            ).map(({ k, icon: Icon }) => (
              <button
                key={k}
                onClick={() => setKind(k)}
                className={`flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-xl border-2 text-sm font-semibold transition-colors ${
                  kind === k
                    ? `${KIND_META[k].cell} border-current`
                    : "border-neutral-200 bg-white text-neutral-500"
                }`}
              >
                <Icon size={20} />
                {KIND_META[k].label}
              </button>
            ))}
          </div>
          <p className="text-xs text-neutral-500">{KIND_META[kind].desc}</p>

          {kind !== "ng" && (
            <div className="flex gap-3">
              <Input
                label="開始"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
              <Input
                label="終了"
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
              />
            </div>
          )}
          <Input
            label="ひとこと（任意）"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="例: 18時までなら入れます"
          />
          {error && <p className="text-sm text-red-600">{error}</p>}
          <Button size="lg" disabled={saving} onClick={save} className="w-full">
            {saving ? "保存中…" : "この日を保存"}
          </Button>
        </Card>
      )}

      {/* 凡例 */}
      <div className="flex flex-wrap gap-3 text-xs text-neutral-500">
        {(Object.keys(KIND_META) as AvailabilityKind[]).map((k) => (
          <span key={k} className="inline-flex items-center gap-1">
            <Badge>{KIND_META[k].short}</Badge> {KIND_META[k].label}
          </span>
        ))}
      </div>
    </div>
  );
}
