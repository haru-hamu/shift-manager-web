import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { syncPeriods, getPeriods } from "@/lib/periods";
import { PeriodsBoard } from "./PeriodsBoard";

export default async function PeriodsPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "admin") redirect("/staff/availability");

  await syncPeriods(session.storeId);
  const periods = await getPeriods(session.storeId);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-bold">提出期間</h1>
        <p className="mt-0.5 text-sm text-neutral-500">
          「どの範囲のシフトをいつまでに集めるか」を決めます。締切が過ぎると自動で公開されます。
        </p>
      </div>
      <PeriodsBoard periods={periods} />
    </div>
  );
}
