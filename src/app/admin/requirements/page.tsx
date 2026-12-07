"use client";

import { useCallback, useEffect, useState } from "react";
import { Button, Input, Select, Card, Badge, EmptyState } from "@/components/ui";
import { WEEKDAY_LABELS, formatDateLabel, shortTime } from "@/lib/date";
import type { Section, ShiftTemplate, ShiftOverride } from "@/lib/db";
import { Plus, Trash2, CalendarClock } from "lucide-react";

export default function RequirementsPage() {
  const [sections, setSections] = useState<Section[]>([]);
  const [templates, setTemplates] = useState<ShiftTemplate[]>([]);
  const [overrides, setOverrides] = useState<ShiftOverride[]>([]);

  const [tSection, setTSection] = useState("");
  const [tWeekday, setTWeekday] = useState("1");
  const [tStart, setTStart] = useState("10:00");
  const [tEnd, setTEnd] = useState("18:00");
  const [tCount, setTCount] = useState("1");

  const [oSection, setOSection] = useState("");
  const [oDate, setODate] = useState("");
  const [oStart, setOStart] = useState("10:00");
  const [oEnd, setOEnd] = useState("18:00");
  const [oCount, setOCount] = useState("1");

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/requirements");
    if (res.ok) {
      const d = await res.json();
      setSections(d.sections);
      setTemplates(d.templates);
      setOverrides(d.overrides);
      if (d.sections[0]) {
        setTSection((s) => s || d.sections[0].id);
        setOSection((s) => s || d.sections[0].id);
      }
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const sectionName = (id: string) => sections.find((s) => s.id === id)?.name ?? "";

  async function addTemplate(e: React.FormEvent) {
    e.preventDefault();
    await fetch("/api/admin/requirements", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "template",
        sectionId: tSection,
        weekday: Number(tWeekday),
        startTime: tStart,
        endTime: tEnd,
        requiredCount: Number(tCount),
      }),
    });
    await load();
  }

  async function addOverride(e: React.FormEvent) {
    e.preventDefault();
    await fetch("/api/admin/requirements", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "override",
        sectionId: oSection,
        date: oDate,
        startTime: oStart,
        endTime: oEnd,
        requiredCount: Number(oCount),
      }),
    });
    await load();
  }

  async function remove(kind: "template" | "override", id: string) {
    await fetch("/api/admin/requirements", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, id }),
    });
    await load();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-bold">必要な人数を決める</h1>
        <p className="mt-0.5 text-sm text-neutral-500">
          曜日ごとの基本の人数と、特定の日だけの変更を登録します。
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* テンプレート */}
        <div className="space-y-3">
          <h2 className="text-sm font-bold text-neutral-700">毎週の基本人数</h2>
          <Card>
            <form onSubmit={addTemplate} className="space-y-3">
              <div className="flex gap-2">
                <Select label="場所" value={tSection} onChange={(e) => setTSection(e.target.value)}>
                  {sections.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </Select>
                <Select label="曜日" value={tWeekday} onChange={(e) => setTWeekday(e.target.value)}>
                  {WEEKDAY_LABELS.map((w, i) => (
                    <option key={i} value={i}>{w}</option>
                  ))}
                </Select>
              </div>
              <div className="flex gap-2">
                <Input label="開始" type="time" value={tStart} onChange={(e) => setTStart(e.target.value)} />
                <Input label="終了" type="time" value={tEnd} onChange={(e) => setTEnd(e.target.value)} />
                <Input label="人数" type="number" min="0" value={tCount} onChange={(e) => setTCount(e.target.value)} className="w-20" />
              </div>
              <Button type="submit" className="w-full"><Plus size={18} />追加</Button>
            </form>
          </Card>
          {templates.length === 0 ? (
            <EmptyState icon={<CalendarClock size={36} strokeWidth={1.5} />} title="まだ登録がありません" />
          ) : (
            <ul className="space-y-2">
              {templates.map((t) => (
                <li key={t.id}>
                  <Card className="flex items-center justify-between py-2.5">
                    <span className="text-sm">
                      <Badge color="orange">{sectionName(t.section_id)}</Badge>{" "}
                      {WEEKDAY_LABELS[t.weekday]}曜 {shortTime(t.start_time)}〜{shortTime(t.end_time)}{" "}
                      <b>{t.required_count}人</b>
                    </span>
                    <button onClick={() => remove("template", t.id)} aria-label="削除"
                      className="flex h-10 w-10 items-center justify-center rounded-xl text-neutral-400 active:bg-red-50 active:text-red-600">
                      <Trash2 size={18} />
                    </button>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* 上書き */}
        <div className="space-y-3">
          <h2 className="text-sm font-bold text-neutral-700">特定の日だけ変える</h2>
          <p className="text-xs text-neutral-500">
            人数を0にすると、その日はその場所は休みになります。
          </p>
          <Card>
            <form onSubmit={addOverride} className="space-y-3">
              <div className="flex gap-2">
                <Select label="場所" value={oSection} onChange={(e) => setOSection(e.target.value)}>
                  {sections.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </Select>
                <Input label="日付" type="date" value={oDate} onChange={(e) => setODate(e.target.value)} />
              </div>
              <div className="flex gap-2">
                <Input label="開始" type="time" value={oStart} onChange={(e) => setOStart(e.target.value)} />
                <Input label="終了" type="time" value={oEnd} onChange={(e) => setOEnd(e.target.value)} />
                <Input label="人数" type="number" min="0" value={oCount} onChange={(e) => setOCount(e.target.value)} className="w-20" />
              </div>
              <Button type="submit" className="w-full"><Plus size={18} />追加</Button>
            </form>
          </Card>
          {overrides.length === 0 ? (
            <EmptyState icon={<CalendarClock size={36} strokeWidth={1.5} />} title="特定日の変更はありません" />
          ) : (
            <ul className="space-y-2">
              {overrides.map((o) => (
                <li key={o.id}>
                  <Card className="flex items-center justify-between py-2.5">
                    <span className="text-sm">
                      <Badge color="orange">{sectionName(o.section_id)}</Badge>{" "}
                      {formatDateLabel(o.date)} {shortTime(o.start_time)}〜{shortTime(o.end_time)}{" "}
                      <b>{o.required_count}人</b>
                    </span>
                    <button onClick={() => remove("override", o.id)} aria-label="削除"
                      className="flex h-10 w-10 items-center justify-center rounded-xl text-neutral-400 active:bg-red-50 active:text-red-600">
                      <Trash2 size={18} />
                    </button>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
