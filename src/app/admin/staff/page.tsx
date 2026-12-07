"use client";

import { useCallback, useEffect, useState } from "react";
import { Button, Input, Select, Card, Badge } from "@/components/ui";
import type { Section } from "@/lib/db";
import { UserPlus, KeyRound, Trash2 } from "lucide-react";

interface StaffRow {
  id: string;
  staff_code: string;
  name: string;
  role: "staff" | "admin";
  urgent_fill_opt_in: boolean;
  is_active: boolean;
  sections: { section_id: string; preferred: boolean }[];
}

export default function AdminStaffPage() {
  const [sections, setSections] = useState<Section[]>([]);
  const [staff, setStaff] = useState<StaffRow[]>([]);

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState("staff");
  const [pin, setPin] = useState("");
  const [secIds, setSecIds] = useState<string[]>([]);
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/staff");
    if (res.ok) {
      const d = await res.json();
      setSections(d.sections);
      setStaff(d.staff);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const sectionName = (id: string) => sections.find((s) => s.id === id)?.name ?? "";

  function toggleSec(id: string) {
    setSecIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    const res = await fetch("/api/admin/staff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        staffCode: code, name, role, pin,
        sectionIds: secIds, preferredIds: secIds,
      }),
    });
    const d = await res.json();
    if (res.ok) {
      setMsg("追加しました");
      setCode(""); setName(""); setPin(""); setSecIds([]);
      await load();
    } else {
      setMsg(d.error ?? "追加に失敗しました");
    }
  }

  async function resetPin(staffId: string) {
    const newPin = prompt("新しいPIN（4桁）を入力");
    if (!newPin) return;
    const res = await fetch("/api/admin/staff", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ staffId, resetPin: newPin }),
    });
    alert(res.ok ? "PINをリセットしました" : "失敗しました");
  }

  async function remove(staffId: string) {
    if (!confirm("このスタッフを削除しますか？")) return;
    await fetch("/api/admin/staff", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ staffId }),
    });
    await load();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-bold">スタッフの管理</h1>
        <p className="mt-0.5 text-sm text-neutral-500">
          スタッフを登録すると、そのコードとPINでログインできます。
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <div className="space-y-3">
          <h2 className="text-sm font-bold text-neutral-700">スタッフを追加</h2>
          <Card>
            <form onSubmit={add} className="space-y-3">
              <div className="flex gap-2">
                <Input label="スタッフコード" value={code} onChange={(e) => setCode(e.target.value)} placeholder="004" />
                <Input label="名前" value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="flex gap-2">
                <Select label="権限" value={role} onChange={(e) => setRole(e.target.value)}>
                  <option value="staff">スタッフ</option>
                  <option value="admin">管理者</option>
                </Select>
                <Input label="最初のPIN（4桁）" value={pin} onChange={(e) => setPin(e.target.value)} placeholder="1234" />
              </div>
              <div>
                <span className="mb-1.5 block text-sm font-medium text-neutral-700">できる場所</span>
                <div className="flex flex-wrap gap-2">
                  {sections.map((s) => (
                    <button
                      type="button"
                      key={s.id}
                      onClick={() => toggleSec(s.id)}
                      className={`rounded-xl border px-3 py-2 text-sm font-medium transition-colors ${
                        secIds.includes(s.id)
                          ? "border-[#e8621f] bg-orange-50 text-[#cf5316]"
                          : "border-neutral-300 text-neutral-600"
                      }`}
                    >
                      {s.name}
                    </button>
                  ))}
                </div>
              </div>
              <Button type="submit" size="lg" className="w-full"><UserPlus size={20} />追加する</Button>
              {msg && <p className="text-sm text-neutral-600">{msg}</p>}
            </form>
          </Card>
        </div>

        <div className="space-y-3">
          <h2 className="text-sm font-bold text-neutral-700">スタッフ一覧（{staff.length}人）</h2>
          <ul className="space-y-2">
            {staff.map((s) => (
              <li key={s.id}>
                <Card className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">
                      {s.name}{" "}
                      <span className="text-sm text-neutral-500">（{s.staff_code}）</span>
                    </span>
                    <span className="flex items-center gap-1">
                      {s.role === "admin" && <Badge color="orange">管理者</Badge>}
                      {s.urgent_fill_opt_in && <Badge color="green">急募OK</Badge>}
                    </span>
                  </div>
                  <div className="text-xs text-neutral-500">
                    {s.sections.map((x) => sectionName(x.section_id)).join(" / ") || "場所が未設定"}
                  </div>
                  <div className="flex gap-2 pt-1">
                    <Button variant="secondary" onClick={() => resetPin(s.id)}>
                      <KeyRound size={16} />PINリセット
                    </Button>
                    <Button variant="ghost" onClick={() => remove(s.id)}>
                      <Trash2 size={16} />削除
                    </Button>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
