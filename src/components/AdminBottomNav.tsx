"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarRange, CalendarCog, Users2, Zap, UserCog } from "lucide-react";

// 管理者用の下固定ナビ。スタッフ側と同じトーン。
const items = [
  { href: "/admin/periods", label: "提出期間", icon: CalendarRange },
  { href: "/admin/generate", label: "シフト", icon: CalendarCog },
  { href: "/admin/requirements", label: "必要人数", icon: Users2 },
  { href: "/admin/urgent", label: "急募", icon: Zap },
  { href: "/admin/staff", label: "スタッフ", icon: UserCog },
];

export function AdminBottomNav() {
  const pathname = usePathname();
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-20 border-t border-neutral-200 bg-white pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto flex max-w-5xl">
        {items.map((item) => {
          const active =
            pathname === item.href || pathname.startsWith(item.href + "/");
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium transition-colors ${
                active ? "text-[#e8621f]" : "text-neutral-400"
              }`}
            >
              <Icon size={24} strokeWidth={active ? 2.4 : 2} />
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
