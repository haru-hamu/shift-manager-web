"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Card, Badge, Button, EmptyState } from "@/components/ui";
import { formatDateLabel, shortTime } from "@/lib/date";
import type { ShiftDetail } from "@/lib/queries";
import type { ShiftPeriod } from "@/lib/db";
import type { FlexibleCandidate } from "@/app/api/admin/contact-flexible/route";
import { Wand2, X, CalendarCog, GanttChartSquare, ListTodo, MessageCircleWarning } from "lucide-react";

interface StaffLite {
  id: string;
  name: string;
  staff_code: string;
}

interface SectionLite {
  id: string;
  name: string;
}

// セクションごとのバー色（順番に割り当て）
const SECTION_COLORS = [
  "bg-orange-400",
  "bg-sky-400",
  "bg-emerald-400",
  "bg-violet-400",
  "bg-rose-400",
  "bg-amber-400",
];

function toMin(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

export function GenerateBoard({
  period,
  shifts,
  staff,
  sections,
  openTime,
  closeTime,
}: {
  period: ShiftPeriod;
  shifts: ShiftDetail[];
  staff: StaffLite[];
  sections: SectionLite[];
  openTime: string;
  closeTime: string;
}) {
  const router = useRouter();
  const [view, setView] = useState<"timeline" | "edit">("timeline");
  const [generating, setGenerating] = useState(false);
  const [message, setMessage] = useState("");
  const [contactDate, setContactDate] = useState<string | null>(null);

  const sectionColor = new Map<string, string>();
  sections.forEach((s, i) => sectionColor.set(s.id, SECTION_COLORS[i % SECTION_COLORS.length]));

  // タイムラインの目盛り範囲（営業時間とシフトの実時間の広い方）
  let minM = toMin(openTime);
  let maxM = toMin(closeTime);
  for (const s of shifts) {
    minM = Math.min(minM, toMin(s.start_time));
    maxM = Math.max(maxM, toMin(s.end_time));
  }
  if (maxM <= minM) maxM = minM + 60;
  const pct = (m: number) => ((Math.min(Math.max(m, minM), maxM) - minM) / (maxM - minM)) * 100;

  // 2時間おきの目盛り
  const ticks: number[] = [];
  for (let m = Math.ceil(minM / 120) * 120; m <= maxM; m += 120) ticks.push(m);

  async function generate() {
    const warn =
      period.status === "collecting"
        ? `${formatDateLabel(period.start_date)}〜${formatDateLabel(period.end_date)} のシフトを自動で組みます。よろしいですか？`
        : "シフトを組み直します。手で調整した分も作り直されます。よろしいですか？";
    if (!confirm(warn)) return;
    setGenerating(true);
    setMessage("");
    try {
      const res = await fetch("/api/admin/generate-shifts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ periodId: period.id }),
      });
      const data = await res.json();
      if (res.ok) {
        setMessage(
          `完了：枠${data.summary.requirements} / 割当${data.summary.assignments} / 足りてる${data.summary.filled} / 不足${data.summary.open}`
        );
        router.refresh();
      } else {
        setMessage(data.error ?? "生成に失敗しました");
      }
    } finally {
      setGenerating(false);
    }
  }

  async function addStaff(shiftId: string, staffId: string) {
    if (!staffId) return;
    await fetch("/api/admin/assign", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shiftId, staffId }),
    });
    router.refresh();
  }

  async function removeStaff(shiftId: string, staffId: string) {
    await fetch("/api/admin/assign", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shiftId, staffId }),
    });
    router.refresh();
  }

  const byDate = new Map<string, ShiftDetail[]>();
  for (const s of shifts) {
    const list = byDate.get(s.date) ?? [];
    list.push(s);
    byDate.set(s.date, list);
  }
  const dates = [...byDate.keys()].sort();

  return (
    <div className="space-y-4">
      <button
        onClick={generate}
        disabled={generating}
        className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#e8621f] px-5 text-base font-semibold text-white transition-colors active:bg-[#cf5316] disabled:opacity-50"
      >
        <Wand2 size={20} />
        {generating ? "作成中…" : shifts.length > 0 ? "シフトを組み直す" : "この期間のシフトを組む"}
      </button>
      {message && (
        <p className="rounded-xl bg-neutral-100 px-3 py-2 text-sm text-neutral-700">{message}</p>
      )}
      {period.status === "collecting" && (
        <p className="rounded-xl bg-orange-50 px-3 py-2 text-sm text-orange-700">
          この期間はまだ提出受付中です。締切（{formatDateLabel(period.deadline)}）を過ぎると自動で組まれて公開されます。
        </p>
      )}

      {/* 表示切り替え */}
      <div className="flex rounded-xl bg-neutral-100 p-1">
        {(
          [
            { key: "timeline", label: "タイムライン", icon: GanttChartSquare },
            { key: "edit", label: "リストで編集", icon: ListTodo },
          ] as const
        ).map((t) => (
          <button
            key={t.key}
            onClick={() => setView(t.key)}
            className={`flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg text-sm font-semibold transition-colors ${
              view === t.key ? "bg-white text-neutral-900 shadow-sm" : "text-neutral-500"
            }`}
          >
            <t.icon size={16} />
            {t.label}
          </button>
        ))}
      </div>

      {dates.length === 0 ? (
        <EmptyState
          icon={<CalendarCog size={40} strokeWidth={1.5} />}
          title="まだシフトがありません"
          hint="「必要人数」で枠を決めてから、上のボタンで自動作成してください。"
        />
      ) : view === "timeline" ? (
        <div className="space-y-5">
          {/* セクション凡例 */}
          <div className="flex flex-wrap gap-3 text-xs text-neutral-600">
            {sections.map((s) => (
              <span key={s.id} className="inline-flex items-center gap-1.5">
                <span className={`inline-block h-3 w-3 rounded ${sectionColor.get(s.id)}`} />
                {s.name}
              </span>
            ))}
          </div>

          {dates.map((date) => {
            const dayShifts = byDate.get(date)!;
            const shortage = dayShifts.reduce(
              (sum, s) =>
                s.status !== "cancelled"
                  ? sum + Math.max(0, s.required_count - s.assignments.length)
                  : sum,
              0
            );
            // 行 = 割当（スタッフ×シフト）
            const rows = dayShifts.flatMap((s) =>
              s.assignments.map((a) => ({
                key: `${s.id}|${a.staff_id}`,
                name: a.staff_name,
                start: s.start_time,
                end: s.end_time,
                color: sectionColor.get(s.section_id) ?? "bg-neutral-400",
              }))
            );
            rows.sort((a, b) => toMin(a.start) - toMin(b.start) || (a.name < b.name ? -1 : 1));

            return (
              <div key={date}>
                <div className="mb-1.5 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-neutral-700">{formatDateLabel(date)}</h3>
                  {shortage > 0 && (
                    <button
                      onClick={() => setContactDate(date)}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-red-50 px-2.5 text-xs font-semibold text-red-600 active:bg-red-100"
                    >
                      <MessageCircleWarning size={14} />
                      あと{shortage}人 — △の人に連絡
                    </button>
                  )}
                </div>
                <Card className="space-y-1.5 !p-3">
                  {/* 時刻目盛り */}
                  <div className="relative ml-16 h-5">
                    {ticks.map((m) => (
                      <span
                        key={m}
                        className="absolute -translate-x-1/2 text-[10px] text-neutral-400"
                        style={{ left: `${pct(m)}%` }}
                      >
                        {Math.floor(m / 60)}
                      </span>
                    ))}
                  </div>
                  {rows.length === 0 && (
                    <p className="ml-16 py-1 text-xs text-neutral-400">まだ誰も入っていません</p>
                  )}
                  {rows.map((r) => (
                    <div key={r.key} className="flex items-center gap-2">
                      <span className="w-14 shrink-0 truncate text-xs font-medium text-neutral-700">
                        {r.name}
                      </span>
                      <div className="relative h-7 flex-1 rounded-md bg-neutral-100">
                        {ticks.map((m) => (
                          <span
                            key={m}
                            className="absolute top-0 h-full w-px bg-neutral-200"
                            style={{ left: `${pct(m)}%` }}
                          />
                        ))}
                        <div
                          className={`absolute top-0.5 flex h-6 items-center justify-center overflow-hidden rounded-md px-1 text-[10px] font-semibold text-white ${r.color}`}
                          style={{
                            left: `${pct(toMin(r.start))}%`,
                            width: `${Math.max(pct(toMin(r.end)) - pct(toMin(r.start)), 3)}%`,
                          }}
                        >
                          {shortTime(r.start)}-{shortTime(r.end)}
                        </div>
                      </div>
                    </div>
                  ))}
                  {/* 不足枠のバー */}
                  {dayShifts
                    .filter((s) => s.status !== "cancelled" && s.required_count > s.assignments.length)
                    .map((s) => (
                      <div key={`short-${s.id}`} className="flex items-center gap-2">
                        <span className="w-14 shrink-0 truncate text-xs font-semibold text-red-500">
                          不足
                        </span>
                        <div className="relative h-7 flex-1 rounded-md bg-neutral-50">
                          <div
                            className="absolute top-0.5 flex h-6 items-center justify-center overflow-hidden rounded-md border-2 border-dashed border-red-300 bg-red-50 px-1 text-[10px] font-semibold text-red-500"
                            style={{
                              left: `${pct(toMin(s.start_time))}%`,
                              width: `${Math.max(pct(toMin(s.end_time)) - pct(toMin(s.start_time)), 3)}%`,
                            }}
                          >
                            {s.section_name} あと{s.required_count - s.assignments.length}人
                          </div>
                        </div>
                      </div>
                    ))}
                </Card>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-4">
          {dates.map((date) => (
            <div key={date}>
              <h3 className="mb-2 text-sm font-bold text-neutral-700">{formatDateLabel(date)}</h3>
              <div className="grid gap-2 sm:grid-cols-2">
                {byDate.get(date)!.map((s) => (
                  <Card key={s.id} className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">
                        <Badge color="orange">{s.section_name}</Badge>{" "}
                        {shortTime(s.start_time)}〜{shortTime(s.end_time)}
                      </span>
                      {s.status === "filled" ? (
                        <Badge color="green">
                          OK {s.assignments.length}/{s.required_count}
                        </Badge>
                      ) : (
                        <Badge color="red">あと{s.required_count - s.assignments.length}人</Badge>
                      )}
                      {s.is_urgent && <Badge color="orange">急募</Badge>}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {s.assignments.length === 0 && (
                        <span className="text-xs text-neutral-400">まだ誰もいません</span>
                      )}
                      {s.assignments.map((a) => (
                        <span
                          key={a.staff_id}
                          className="inline-flex items-center gap-1 rounded-lg bg-neutral-100 py-1 pl-2.5 pr-1 text-xs"
                        >
                          {a.staff_name}
                          <button
                            onClick={() => removeStaff(s.id, a.staff_id)}
                            aria-label={`${a.staff_name}を外す`}
                            className="flex h-5 w-5 items-center justify-center rounded text-neutral-400 active:bg-red-100 active:text-red-600"
                          >
                            <X size={14} />
                          </button>
                        </span>
                      ))}
                    </div>
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        addStaff(s.id, e.target.value);
                        e.target.value = "";
                      }}
                      className="h-11 w-full rounded-xl border border-neutral-300 px-2 text-sm"
                    >
                      <option value="">＋ スタッフを追加</option>
                      {staff
                        .filter((st) => !s.assignments.some((a) => a.staff_id === st.id))
                        .map((st) => (
                          <option key={st.id} value={st.id}>
                            {st.name}（{st.staff_code}）
                          </option>
                        ))}
                    </select>
                    {s.required_count > s.assignments.length && (
                      <Button variant="ghost" onClick={() => setContactDate(s.date)} className="w-full">
                        <MessageCircleWarning size={16} />
                        △（出れるけど出ない）の人に連絡
                      </Button>
                    )}
                  </Card>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {contactDate && (
        <ContactFlexibleSheet date={contactDate} onClose={() => setContactDate(null)} />
      )}
    </div>
  );
}

/** その日に△（flexible）を出しているスタッフを選んでPush連絡するボトムシート */
function ContactFlexibleSheet({ date, onClose }: { date: string; onClose: () => void }) {
  const [candidates, setCandidates] = useState<FlexibleCandidate[] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState("");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState("");

  useEffect(() => {
    let alive = true;
    fetch(`/api/admin/contact-flexible?date=${date}`)
      .then((r) => r.json())
      .then((d) => {
        if (!alive) return;
        const list = (d.data ?? []) as FlexibleCandidate[];
        setCandidates(list);
        setSelected(new Set(list.filter((c) => c.has_push).map((c) => c.staff_id)));
      });
    return () => {
      alive = false;
    };
  }, [date]);

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function send() {
    if (selected.size === 0) return;
    setSending(true);
    setResult("");
    try {
      const res = await fetch("/api/admin/contact-flexible", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date,
          staffIds: [...selected],
          message: msg || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setResult(`${data.targets}人に送信しました（通知が届いた端末: ${data.notified}）`);
      } else {
        setResult(data.error ?? "送信に失敗しました");
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/40" onClick={onClose}>
      <div
        className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-4 pb-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-base font-bold">
            {formatDateLabel(date)} — △の人に連絡
          </h3>
          <button onClick={onClose} aria-label="閉じる" className="flex h-9 w-9 items-center justify-center rounded-xl text-neutral-400 active:bg-neutral-100">
            <X size={20} />
          </button>
        </div>
        <p className="mb-3 text-xs text-neutral-500">
          この日を「出れるけど出ない（△）」で提出していて、まだシフトに入っていない人の一覧です。
        </p>

        {candidates === null ? (
          <p className="py-6 text-center text-sm text-neutral-400">読み込み中…</p>
        ) : candidates.length === 0 ? (
          <p className="py-6 text-center text-sm text-neutral-400">
            この日に△を出している人はいません
          </p>
        ) : (
          <>
            <ul className="mb-3 space-y-1.5">
              {candidates.map((c) => (
                <li key={c.staff_id}>
                  <label className="flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl border border-neutral-200 px-3 py-2">
                    <input
                      type="checkbox"
                      checked={selected.has(c.staff_id)}
                      onChange={() => toggle(c.staff_id)}
                      className="h-5 w-5 accent-[#e8621f]"
                    />
                    <span className="flex-1">
                      <span className="text-sm font-medium">{c.name}</span>
                      <span className="ml-2 text-xs text-neutral-500">
                        {shortTime(c.start_time)}〜{shortTime(c.end_time)} なら可
                      </span>
                    </span>
                    {!c.has_push && <Badge color="red">通知届かない</Badge>}
                  </label>
                </li>
              ))}
            </ul>
            <textarea
              value={msg}
              onChange={(e) => setMsg(e.target.value)}
              placeholder={`空欄なら定型文: 「${formatDateLabel(date)} のシフトに空きが出ました。入れる場合は店長まで連絡してください。」`}
              rows={3}
              className="mb-3 w-full rounded-xl border border-neutral-300 p-3 text-sm outline-none focus:border-[#e8621f]"
            />
            {result && (
              <p className="mb-3 rounded-xl bg-neutral-100 px-3 py-2 text-sm text-neutral-700">
                {result}
              </p>
            )}
            <Button size="lg" disabled={sending || selected.size === 0} onClick={send} className="w-full">
              {sending ? "送信中…" : `選んだ${selected.size}人に通知を送る`}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
