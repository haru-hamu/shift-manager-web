import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { AdminBottomNav } from "@/components/AdminBottomNav";
import { LogoutButton } from "@/components/LogoutButton";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "admin") redirect("/staff/availability");

  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-10 border-b border-neutral-200 bg-white print:hidden">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <span className="text-base font-bold text-[#e8621f]">
            シフト管理<span className="ml-1 text-xs font-medium text-neutral-400">店長</span>
          </span>
          <div className="flex items-center gap-3">
            <span className="text-sm text-neutral-600">{session.name} さん</span>
            <LogoutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 p-4 pb-28 print:p-0 print:pb-0">{children}</main>
      <div className="print:hidden">
        <AdminBottomNav />
      </div>
    </div>
  );
}
