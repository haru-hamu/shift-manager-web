import { SignJWT, jwtVerify } from "jose";
import type { Role } from "@/lib/db";

// JWTの署名/検証のみ（next/headers に依存しない）。
// proxy.ts（旧middleware）と session.ts の両方から使えるようにここに切り出す。

export const SESSION_COOKIE_NAME = "shift_session";
export const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 30; // 30日

export interface SessionPayload {
  staffId: string;
  storeId: string;
  role: Role;
  name: string;
}

function getSecret(): Uint8Array {
  const secret = process.env.SESSION_SECRET;
  if (!secret) {
    throw new Error("SESSION_SECRET が設定されていません。.env.local を確認してください。");
  }
  return new TextEncoder().encode(secret);
}

export async function createSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SEC}s`)
    .sign(getSecret());
}

export async function verifySessionToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret());
    if (
      typeof payload.staffId === "string" &&
      typeof payload.storeId === "string" &&
      typeof payload.name === "string" &&
      (payload.role === "staff" || payload.role === "admin")
    ) {
      return {
        staffId: payload.staffId,
        storeId: payload.storeId,
        role: payload.role,
        name: payload.name,
      };
    }
    return null;
  } catch {
    return null;
  }
}
