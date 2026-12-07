import { redirect } from "next/navigation";
import Link from "next/link";
import { getSession } from "@/lib/auth/session";
import { getStoreShifts, getStaffList, getStore, getSections } from "@/lib/queries";
import { syncPeriods, getPeriods } from "@/lib/periods";
import { GenerateBoard } from "./GenerateBoard";
import { PeriodPicker } from "@/components/PeriodPicker";
import { EmptyState } from "@/components/ui";
import { CalendarRange } from "lucide-react";

export default async function GeneratePage(props: {
  searchParams: Promise<{ period?: string }>;
}) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "admin") redirect("/staff/availability");

  await syncPeriods(session.storeId);
  const periods = await getPeriods(session.storeId);

  const sp = await props.searchParams;
  const selected =
    periods.find((p) => p.id === sp.period) ??
    periods.find((p) => p.status !== "final") ??
    periods[0];

  if (!selected) {
    return (
      <div className="space-y-4">
        <h1 className="text-lg font-bold">シフトを作る</h1>
        <EmptyState
          icon={<CalendarRange size={40} strokeWidth={1.5} />}
          title="まだ提出期間がありません"
          hint="まず「提出期間」でシフトを集める範囲と締切を決めてください。"
        />
        <Link
          href="/admin/periods"
          className="inline-flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#e8621f] px-5 text-base font-semibold text-white active:bg-[#cf5316]"
        >
          提出期間を作る
        </Link>
      </div>
    );
  }

  const [shifts, staff, store, sections] = await Promise.all([
    getStoreShifts(session.storeId, selected.start_date, selected.end_date),
    getStaffList(session.storeId),
    getStore(session.storeId),
    getSections(session.storeId),
  ]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-bold">シフトを作る</h1>
        <p className="mt-0.5 text-sm text-neutral-500">
          みんなの希望をもとに自動で組み、バーを見ながら手で調整できます。
        </p>
      </div>
      <PeriodPicker periods={periods} selectedId={selected.id} />
      <GenerateBoard
        period={selected}
        shifts={shifts}
        staff={staff.map((s) => ({ id: s.id, name: s.name, staff_code: s.staff_code }))}
        sections={sections.map((s) => ({ id: s.id, name: s.name }))}
        openTime={store?.open_time ?? "09:00:00"}
        closeTime={store?.close_time ?? "23:00:00"}
      />
    </div>
  );
}
