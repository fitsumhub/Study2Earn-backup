/** Password hashing with scrypt (memory-hard, built into Node — no native dependency). */
import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";

import { q1 } from "../db/client.server";

const N = 2 ** 15;
const R = 8;
const P = 1;
const KEYLEN = 64;
const MAXMEM = 96 * 1024 * 1024;

function derive(password: string, salt: Buffer, n: number, r: number, p: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCb(
      password.normalize("NFKC"),
      salt,
      KEYLEN,
      { N: n, r, p, maxmem: MAXMEM },
      (err, key) => (err ? reject(err) : resolve(key)),
    );
  });
}

export async function hashPassword(password: string, _db?: unknown): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, N, R, P);
  return `scrypt$${N}$${R}$${P}$${salt.toString("base64")}$${key.toString("base64")}`;
}

export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  if (!stored) return false;
  // Accounts created by the Cloudflare version: bcrypt, computed by Postgres (pgcrypto).
  if (stored.startsWith("bcrypt$")) {
    const digest = createHash("sha256").update(password.normalize("NFKC")).digest("base64");
    try {
      const row = await q1<{ ok: boolean }>("select crypt($1, $2) = $2 as ok", [
        digest,
        stored.slice("bcrypt$".length),
      ]);
      return row?.ok === true;
    } catch {
      return false;
    }
  }
  const [scheme, n, r, p, saltB64, keyB64] = stored.split("$");
  if (scheme !== "scrypt" || !saltB64 || !keyB64) return false;
  try {
    const expected = Buffer.from(keyB64, "base64");
    const actual = await derive(password, Buffer.from(saltB64, "base64"), +n, +r, +p);
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

let dummy: Promise<string> | null = null;
/** Burn the same CPU as a real check so response time doesn't reveal whether an email exists. */
export async function verifyAgainstDummy(password: string): Promise<false> {
  dummy ??= hashPassword("not-a-real-password-just-for-timing");
  await verifyPassword(password, await dummy);
  return false;
}
