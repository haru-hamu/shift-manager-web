"use client";

import { useEffect, useState } from "react";
import { Button, Input, Card } from "@/components/ui";
import { PushPermissionButton } from "@/components/PushPermissionButton";

export default function SettingsPage() {
  const [optIn, setOptIn] = useState<boolean | null>(null);
  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [pinMsg, setPinMsg] = useState("");
  const [isIOSStandalone, setIsIOSStandalone] = useState(true);

  useEffect(() => {
    fetch("/api/staff/opt-in")
      .then((r) => r.json())
      .then((d) => setOptIn(!!d.optIn));

    // iOS Safari の非standalone(ホーム画面未追加)を検出
    const nav = window.navigator as Navigator & { standalone?: boolean };
    const isIOS = /iphone|ipad|ipod/i.test(nav.userAgent);
    const standalone =
      nav.standalone === true ||
      window.matchMedia("(display-mode: standalone)").matches;
    setIsIOSStandalone(!isIOS || standalone);
  }, []);

  async function toggleOptIn() {
    const next = !optIn;
    setOptIn(next);
    await fetch("/api/staff/opt-in", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ optIn: next }),
    });
  }

  async function changePin(e: React.FormEvent) {
    e.preventDefault();
    setPinMsg("");
    const res = await fetch("/api/staff/pin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPin, newPin }),
    });
    const data = await res.json();
    if (res.ok) {
      setPinMsg("PINを変更しました ✅");
      setCurrentPin("");
      setNewPin("");
    } else {
      setPinMsg(data.error ?? "変更に失敗しました");
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-bold">設定</h1>
        <p className="mt-0.5 text-sm text-neutral-500">通知やPINの設定ができます。</p>
      </div>
      {!isIOSStandalone && (
        <Card className="border-orange-300 bg-orange-50">
          <p className="text-sm text-orange-800">
            📱 iPhoneで通知を受け取るには、Safariの共有ボタンから
            <b>「ホーム画面に追加」</b>してから、追加されたアイコンでこのアプリを開いてください。
          </p>
        </Card>
      )}

      <Card>
        <h2 className="mb-2 font-semibold">急な穴埋め通知</h2>
        <p className="mb-3 text-sm text-neutral-600">
          ONにすると、シフトに急な穴が空いたときだけ通知が届きます。
        </p>
        <label className="flex items-center gap-3">
          <input
            type="checkbox"
            checked={optIn ?? false}
            onChange={toggleOptIn}
            disabled={optIn === null}
            className="h-5 w-5 accent-[#e8621f]"
          />
          <span className="text-sm">急な穴埋めの通知を受け取る</span>
        </label>
      </Card>

      <Card>
        <h2 className="mb-2 font-semibold">通知の許可</h2>
        <p className="mb-3 text-sm text-neutral-600">
          この端末で通知を受け取るには許可が必要です。
        </p>
        <PushPermissionButton />
      </Card>

      <Card>
        <h2 className="mb-2 font-semibold">PINの変更</h2>
        <form onSubmit={changePin} className="space-y-3">
          <Input
            label="現在のPIN"
            type="password"
            inputMode="numeric"
            value={currentPin}
            onChange={(e) => setCurrentPin(e.target.value)}
          />
          <Input
            label="新しいPIN（4桁）"
            type="password"
            inputMode="numeric"
            value={newPin}
            onChange={(e) => setNewPin(e.target.value)}
          />
          {pinMsg && <p className="text-sm text-neutral-700">{pinMsg}</p>}
          <Button type="submit">変更する</Button>
        </form>
      </Card>
    </div>
  );
}
