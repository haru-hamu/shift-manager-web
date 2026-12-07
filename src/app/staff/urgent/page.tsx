"use client";

import { useCallback, useEffect, useState } from "react";
import { Button, Card, Badge, EmptyState } from "@/components/ui";
import { formatDateLabel, shortTime } from "@/lib/date";
import { Zap, Check, Hand } from "lucide-react";

interface UrgentShift {
  id: string;
  date: string;
  start_time: string;
  end_time: string;
  section_name: string;
  note: string | null;
  myApplicationStatus: "pending" | "approved" | "rejected" | null;
}

export default function UrgentPage() {
  const [rows, setRows] = useState<UrgentShift[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const res = await fetch("/api/shifts/urgent");
    if (res.ok) setRows((await res.json()).data);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function apply(shiftId: string) {
    await fetch("/api/shifts/apply", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shiftId }),
    });
    await load();
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-bold">急なシフト募集</h1>
        <p className="mt-0.5 text-sm text-neutral-500">
          入れそうな枠があれば「応募する」を押してください。
        </p>
      </div>

      {loading ? (
        <p className="text-sm text-neutral-500">読み込み中…</p>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<Zap size={40} strokeWidth={1.5} />}
          title="今は募集中の枠はありません"
          hint="急な穴が空くと、ここに出て通知が届きます。"
        />
      ) : (
        <ul className="space-y-2">
          {rows.map((s) => (
            <li key={s.id}>
              <Card className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-base font-semibold">
                      {formatDateLabel(s.date)}
                    </div>
                    <div className="mt-0.5 text-sm text-neutral-600">
                      {shortTime(s.start_time)}〜{shortTime(s.end_time)}
                      <span className="ml-2">
                        <Badge color="orange">{s.section_name}</Badge>
                      </span>
                    </div>
                    {s.note && (
                      <div className="mt-1 text-sm text-neutral-500">{s.note}</div>
                    )}
                  </div>
                </div>
                {s.myApplicationStatus === "pending" ? (
                  <div className="flex items-center gap-1.5 text-sm text-neutral-500">
                    <Check size={16} /> 応募済み（返事を待っています）
                  </div>
                ) : s.myApplicationStatus === "approved" ? (
                  <Badge color="green">確定しました</Badge>
                ) : s.myApplicationStatus === "rejected" ? (
                  <Badge color="red">今回は見送り</Badge>
                ) : (
                  <Button size="lg" className="w-full" onClick={() => apply(s.id)}>
                    <Hand size={20} />
                    この枠に応募する
                  </Button>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
