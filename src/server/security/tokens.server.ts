/**
 * Small HMAC-signed, expiring tokens (upload slots, one-click links…). Stateless: nothing to
 * store, nothing to look up, and tampering or expiry makes verification return null.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

import { appSecret } from "../env.server";

const b64 = (b: Buffer | string) => Buffer.from(b).toString("base64url");

function mac(body: string, purpose: string): string {
  return createHmac("sha256", appSecret()).update(`${purpose}.${body}`).digest("base64url");
}

export function signToken(
  purpose: string,
  payload: Record<string, unknown>,
  ttlSec: number,
): string {
  const body = b64(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + ttlSec }));
  return `${body}.${mac(body, purpose)}`;
}

export function verifyToken<T extends Record<string, unknown>>(
  purpose: string,
  token: string,
): (T & { exp: number }) | null {
  if (typeof token !== "string" || token.length > 2000) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const want = Buffer.from(mac(body, purpose));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as T & {
      exp: number;
    };
    if (typeof parsed.exp !== "number" || parsed.exp < Date.now() / 1000) return null;
    return parsed;
  } catch {
    return null;
  }
}
