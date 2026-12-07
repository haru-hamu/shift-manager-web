"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui";

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const buffer = new ArrayBuffer(raw.length);
  const arr = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
  return arr;
}

type State = "loading" | "unsupported" | "default" | "granted" | "denied";

export function PushPermissionButton() {
  const [state, setState] = useState<State>("loading");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      setState("unsupported");
      return;
    }
    setState(Notification.permission as State);
  }, []);

  async function enable() {
    setMessage("");
    try {
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;

      const permission = await Notification.requestPermission();
      setState(permission as State);
      if (permission !== "granted") {
        setMessage("通知が許可されませんでした。");
        return;
      }

      const res = await fetch("/api/push/vapid-public-key");
      const { key } = await res.json();
      if (!key) {
        setMessage("サーバー側のVAPID鍵が未設定です。");
        return;
      }

      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(key),
      });

      const saveRes = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sub.toJSON()),
      });
      if (saveRes.ok) {
        setMessage("通知を有効にしました ✅");
      } else {
        setMessage("購読の保存に失敗しました。");
      }
    } catch (e) {
      console.error(e);
      setMessage("通知の有効化に失敗しました。");
    }
  }

  if (state === "loading") return null;

  if (state === "unsupported") {
    return (
      <p className="text-sm text-neutral-500">
        この端末/ブラウザはWeb Push通知に対応していません。iPhoneの場合は
        「ホーム画面に追加」してから開くと有効になります。
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <Button onClick={enable} disabled={state === "granted"}>
        {state === "granted" ? "通知は有効です" : "通知を有効にする"}
      </Button>
      {state === "denied" && (
        <p className="text-sm text-red-600">
          通知がブロックされています。ブラウザ設定から許可してください。
        </p>
      )}
      {message && <p className="text-sm text-neutral-600">{message}</p>}
    </div>
  );
}
