import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { BottomNav } from "@/components/BottomNav";
import { LogoutButton } from "@/components/LogoutButton";

export default async function StaffLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session) redirect("/login");

  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-10 border-b border-neutral-200 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <span className="text-base font-bold text-[#e8621f]">シフト管理</span>
          <div className="flex items-center gap-3">
            <span className="text-sm text-neutral-600">{session.name} さん</span>
            <LogoutButton />
          </div>
        </div>
      </header>
      {/* 下ナビの高さぶん余白を確保 */}
      <main className="mx-auto w-full max-w-3xl flex-1 p-4 pb-28">{children}</main>
      <BottomNav />
    </div>
  );
}
