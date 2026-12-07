"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarPlus, CalendarCheck, Zap, Settings } from "lucide-react";

// スマホの親指で押せる下固定ナビ。アイコン＋短い文字で直感的に。
// アイコン(関数)はサーバー→クライアントに渡せないため、ここ(クライアント)で定義する。
const items = [
  { href: "/staff/availability", label: "希望を出す", icon: CalendarPlus },
  { href: "/staff/shifts", label: "シフト", icon: CalendarCheck },
  { href: "/staff/urgent", label: "急募", icon: Zap },
  { href: "/staff/settings", label: "設定", icon: Settings },
];

export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-20 border-t border-neutral-200 bg-white pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto flex max-w-3xl">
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
