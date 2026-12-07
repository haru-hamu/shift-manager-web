import "server-only";
import bcrypt from "bcryptjs";

// PIN（4桁想定）を bcrypt でハッシュ化・照合する。平文PINは決してDBに保存しない。

const ROUNDS = 10;

export async function hashPin(pin: string): Promise<string> {
  return bcrypt.hash(pin, ROUNDS);
}

export async function verifyPin(pin: string, hash: string): Promise<boolean> {
  return bcrypt.compare(pin, hash);
}
