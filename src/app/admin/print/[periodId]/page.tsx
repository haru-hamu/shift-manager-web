import { redirect, notFound } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { getPeriod } from "@/lib/periods";
import { getStoreShifts, getStaffList, getStore } from "@/lib/queries";
import { daysInRange, shortTime, weekdayOf, WEEKDAY_LABELS } from "@/lib/date";
import { PrintButton } from "./PrintButton";

// 確定シフトの印刷ビュー。行=日付、列=スタッフ。
export default async function PrintPage(props: {
  params: Promise<{ periodId: string }>;
}) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "admin") redirect("/staff/availability");

  const { periodId } = await props.params;
  const period = await getPeriod(periodId);
  if (!period || period.store_id !== session.storeId) notFound();

  const [shifts, staffList, store] = await Promise.all([
    getStoreShifts(session.storeId, period.start_date, period.end_date),
    getStaffList(session.storeId),
    getStore(session.storeId),
  ]);

  const activeStaff = staffList.filter((s) => s.is_active);

  // 日付×スタッフ → 時間帯リスト
  const cell = new Map<string, string[]>();
  for (const s of shifts) {
    if (s.status === "cancelled") continue;
    for (const a of s.assignments) {
      const key = `${s.date}|${a.staff_id}`;
      const list = cell.get(key) ?? [];
      list.push(`${shortTime(s.start_time)}-${shortTime(s.end_time)}`);
      cell.set(key, list);
    }
  }

  const days = daysInRange(period.start_date, period.end_date);
  const rangeLabel = `${period.start_date.replaceAll("-", "/")} 〜 ${period.end_date.replaceAll("-", "/")}`;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between print:hidden">
        <h1 className="text-lg font-bold">印刷プレビュー</h1>
        <PrintButton />
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-200 bg-white p-3 print:overflow-visible print:rounded-none print:border-0 print:p-0">
        <h2 className="mb-2 text-center text-sm font-bold">
          {store?.name ?? ""} シフト表（{rangeLabel}）
        </h2>
        <table className="w-full border-collapse text-[10px] leading-tight">
          <thead>
            <tr>
              <th className="border border-neutral-300 bg-neutral-100 px-1 py-1 text-left">日付</th>
              {activeStaff.map((s) => (
                <th key={s.id} className="border border-neutral-300 bg-neutral-100 px-1 py-1">
                  {s.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {days.map((d) => {
              const wd = weekdayOf(d);
              const isWeekend = wd === 0 || wd === 6;
              return (
                <tr key={d}>
                  <td
                    className={`whitespace-nowrap border border-neutral-300 px-1 py-1 font-medium ${
                      isWeekend ? "bg-orange-50" : ""
                    }`}
                  >
                    {Number(d.slice(8))}({WEEKDAY_LABELS[wd]})
                  </td>
                  {activeStaff.map((s) => (
                    <td key={s.id} className="border border-neutral-300 px-1 py-1 text-center">
                      {(cell.get(`${d}|${s.id}`) ?? []).join(" / ")}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-neutral-400 print:hidden">
        用紙は横向き（A4ランドスケープ）がおすすめです。ブラウザの印刷ダイアログで設定できます。
      </p>
    </div>
  );
}
