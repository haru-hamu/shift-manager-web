"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button, Input, Card } from "@/components/ui";

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [storeCode, setStoreCode] = useState("");
  const [staffCode, setStaffCode] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storeCode, staffCode, pin }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "ログインに失敗しました");
        return;
      }
      const next = searchParams.get("next");
      router.push(next || data.redirect);
      router.refresh();
    } catch {
      setError("通信エラーが発生しました");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-1 items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <h1 className="mb-1 text-xl font-bold text-[#e8621f]">シフト管理</h1>
        <p className="mb-6 text-sm text-neutral-500">ログイン</p>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="店舗コード"
            value={storeCode}
            onChange={(e) => setStoreCode(e.target.value)}
            placeholder="例: STORE01"
            autoCapitalize="characters"
          />
          <Input
            label="スタッフコード"
            value={staffCode}
            onChange={(e) => setStaffCode(e.target.value)}
            placeholder="001"
          />
          <Input
            label="PIN（4桁）"
            type="password"
            inputMode="numeric"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            placeholder="••••"
          />
          {error && <p className="text-sm text-red-600">{error}</p>}
          <Button type="submit" disabled={loading} className="w-full">
            {loading ? "ログイン中…" : "ログイン"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
