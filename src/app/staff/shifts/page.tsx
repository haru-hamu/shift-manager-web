import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { getStaffConfirmedShifts } from "@/lib/queries";
import { syncPeriods, getPeriods } from "@/lib/periods";
import { Card, Badge, EmptyState } from "@/components/ui";
import { PeriodPicker } from "@/components/PeriodPicker";
import { formatDateLabel, shortTime, todayStr } from "@/lib/date";
import { CalendarCheck, CalendarClock } from "lucide-react";

export default async function MyShiftsPage(props: {
  searchParams: Promise<{ period?: string }>;
}) {
  const session = await getSession();
  if (!session) redirect("/login");

  await syncPeriods(session.storeId);
  const periods = await getPeriods(session.storeId);

  const sp = await props.searchParams;
  const today = todayStr();
  // デフォルト: 今日を含む/これからの期間のうち一番近いもの。なければ最新。
  const upcoming = [...periods]
    .filter((p) => p.end_date >= today)
    .sort((a, b) => (a.start_date < b.start_date ? -1 : 1));
  const selected = periods.find((p) => p.id === sp.period) ?? upcoming[0] ?? periods[0];

  if (!selected) {
    return (
      <div className="space-y-4">
        <h1 className="text-lg font-bold">自分のシフト</h1>
        <EmptyState
          icon={<CalendarCheck size={40} strokeWidth={1.5} />}
          title="まだシフトがありません"
          hint="店長が提出期間を作り、シフトが公開されるとここに表示されます。"
        />
      </div>
    );
  }

  const shifts =
    selected.status === "collecting"
      ? []
      : await getStaffConfirmedShifts(session.staffId, selected.start_date, selected.end_date);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-bold">自分のシフト</h1>
        <p className="mt-0.5 text-sm text-neutral-500">シフトの確定状況もここで確認できます。</p>
      </div>
      <PeriodPicker periods={periods} selectedId={selected.id} />

      {/* 確定状況バナー */}
      {selected.status === "collecting" && (
        <div className="flex items-start gap-2 rounded-xl bg-orange-50 px-3 py-2.5 text-sm text-orange-700">
          <CalendarClock size={18} className="mt-0.5 shrink-0" />
          <span>
            この期間のシフトはまだ公開されていません。希望の締切は{" "}
            <b>{formatDateLabel(selected.deadline)}</b> で、締切後に自動で公開されます。
          </span>
        </div>
      )}
      {selected.status === "adjusting" && (
        <div className="flex items-start gap-2 rounded-xl bg-sky-50 px-3 py-2.5 text-sm text-sky-700">
          <CalendarClock size={18} className="mt-0.5 shrink-0" />
          <span>
            公開中です。<b>{formatDateLabel(selected.adjust_until)}</b>{" "}
            までは調整で変わる可能性があります。それを過ぎると確定です。
          </span>
        </div>
      )}
      {selected.status === "final" && (
        <div className="flex items-start gap-2 rounded-xl bg-green-50 px-3 py-2.5 text-sm text-green-700">
          <CalendarCheck size={18} className="mt-0.5 shrink-0" />
          <span>この期間のシフトは<b>確定</b>しています。</span>
        </div>
      )}

      {selected.status === "collecting" ? null : shifts.length === 0 ? (
        <EmptyState
          icon={<CalendarCheck size={40} strokeWidth={1.5} />}
          title="この期間の自分のシフトはありません"
          hint="希望を出していない、または割り当てがなかった期間です。"
        />
      ) : (
        <ul className="space-y-2">
          {shifts.map((s) => (
            <li key={s.id}>
              <Card className="flex items-center justify-between">
                <div>
                  <div className="text-base font-semibold">{formatDateLabel(s.date)}</div>
                  <div className="mt-0.5 text-sm text-neutral-600">
                    {shortTime(s.start_time)}〜{shortTime(s.end_time)}
                    <span className="ml-2">
                      <Badge color="orange">{s.section_name}</Badge>
                    </span>
                  </div>
                </div>
                {selected.status === "final" ? (
                  <Badge color="green">確定</Badge>
                ) : (
                  <Badge color="orange">調整中</Badge>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
