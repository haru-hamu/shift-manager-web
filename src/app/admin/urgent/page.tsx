"use client";

import { useCallback, useEffect, useState } from "react";
import { Button, Input, Select, Card, Badge, EmptyState } from "@/components/ui";
import { formatDateLabel, shortTime, nextYearMonth } from "@/lib/date";
import type { Section } from "@/lib/db";
import { Megaphone, BellRing, Zap } from "lucide-react";

interface UrgentApp {
  id: string;
  staff_id: string;
  staff_name: string;
  status: "pending" | "approved" | "rejected";
}
interface UrgentShift {
  id: string;
  date: string;
  start_time: string;
  end_time: string;
  section_name: string;
  required_count: number;
  status: string;
  note: string | null;
  applications: UrgentApp[];
}

export default function AdminUrgentPage() {
  const [sections, setSections] = useState<Section[]>([]);
  const [rows, setRows] = useState<UrgentShift[]>([]);
  const [date, setDate] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [start, setStart] = useState("17:00");
  const [end, setEnd] = useState("22:00");
  const [count, setCount] = useState("1");
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState("");
  const [remindYm, setRemindYm] = useState(nextYearMonth());
  const [remindMsg, setRemindMsg] = useState("");

  const load = useCallback(async () => {
    const [reqRes, urgentRes] = await Promise.all([
      fetch("/api/admin/requirements"),
      fetch("/api/admin/urgent"),
    ]);
    if (reqRes.ok) {
      const d = await reqRes.json();
      setSections(d.sections);
      if (d.sections[0]) setSectionId((s) => s || d.sections[0].id);
    }
    if (urgentRes.ok) setRows((await urgentRes.json()).data);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    const res = await fetch("/api/admin/urgent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        date, sectionId, startTime: start, endTime: end,
        requiredCount: Number(count), note,
      }),
    });
    const d = await res.json();
    if (res.ok) {
      setMsg(`募集しました。対象${d.targets}人に通知（送信${d.notified}件）`);
      setNote("");
      await load();
    } else {
      setMsg(d.error ?? "作成に失敗しました");
    }
  }

  async function decide(applicationId: string, decision: "approve" | "reject") {
    await fetch("/api/admin/decide", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ applicationId, decision }),
    });
    await load();
  }

  async function remind() {
    setRemindMsg("");
    const res = await fetch("/api/admin/remind-missing", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ym: remindYm }),
    });
    const d = await res.json();
    setRemindMsg(res.ok ? `未提出${d.targets}人に通知（送信${d.notified}件）` : (d.error ?? "失敗しました"));
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-bold">急募と通知</h1>
        <p className="mt-0.5 text-sm text-neutral-500">
          急な穴を募集したり、希望を出していない人に催促したりできます。
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <div className="space-y-3">
          <h2 className="text-sm font-bold text-neutral-700">急なシフトを募集する</h2>
          <Card>
            <form onSubmit={create} className="space-y-3">
              <div className="flex gap-2">
                <Input label="日付" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
                <Select label="場所" value={sectionId} onChange={(e) => setSectionId(e.target.value)}>
                  {sections.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </Select>
              </div>
              <div className="flex gap-2">
                <Input label="開始" type="time" value={start} onChange={(e) => setStart(e.target.value)} />
                <Input label="終了" type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
                <Input label="人数" type="number" min="1" value={count} onChange={(e) => setCount(e.target.value)} className="w-16" />
              </div>
              <Input label="ひとこと（任意）" value={note} onChange={(e) => setNote(e.target.value)} />
              <Button type="submit" size="lg" className="w-full"><Megaphone size={20} />募集して通知を送る</Button>
              {msg && <p className="text-sm text-neutral-600">{msg}</p>}
            </form>
          </Card>
        </div>

        <div className="space-y-3">
          <h2 className="text-sm font-bold text-neutral-700">希望未提出の人に催促</h2>
          <Card className="space-y-3">
            <div className="flex items-center gap-2">
              <label className="text-sm text-neutral-600">対象月</label>
              <input type="month" value={remindYm} onChange={(e) => setRemindYm(e.target.value)}
                className="h-11 rounded-xl border border-neutral-300 px-3 text-base" />
            </div>
            <Button onClick={remind} variant="secondary" size="lg" className="w-full">
              <BellRing size={20} />未提出の人に通知
            </Button>
            {remindMsg && <p className="text-sm text-neutral-600">{remindMsg}</p>}
          </Card>
        </div>
      </div>

      <div className="space-y-3">
        <h2 className="text-sm font-bold text-neutral-700">募集中の枠と応募</h2>
        {rows.length === 0 ? (
          <EmptyState icon={<Zap size={40} strokeWidth={1.5} />} title="今は募集中の枠はありません" />
        ) : (
          <ul className="space-y-2">
            {rows.map((s) => (
              <li key={s.id}>
                <Card className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">
                      <Badge color="orange">{s.section_name}</Badge> {formatDateLabel(s.date)}{" "}
                      {shortTime(s.start_time)}〜{shortTime(s.end_time)}（{s.required_count}人）
                    </span>
                    {s.status === "filled" ? <Badge color="green">埋まった</Badge> : <Badge color="red">募集中</Badge>}
                  </div>
                  {s.note && <p className="text-sm text-neutral-500">{s.note}</p>}
                  <div className="space-y-1.5">
                    {s.applications.length === 0 ? (
                      <p className="text-xs text-neutral-400">まだ応募はありません</p>
                    ) : (
                      s.applications.map((a) => (
                        <div key={a.id} className="flex items-center justify-between text-sm">
                          <span>
                            {a.staff_name}{" "}
                            {a.status === "approved" && <Badge color="green">承認</Badge>}
                            {a.status === "rejected" && <Badge color="red">見送り</Badge>}
                          </span>
                          {a.status === "pending" && (
                            <span className="flex gap-2">
                              <Button onClick={() => decide(a.id, "approve")}>承認</Button>
                              <Button variant="ghost" onClick={() => decide(a.id, "reject")}>見送り</Button>
                            </span>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
