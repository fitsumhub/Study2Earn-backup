/**
 * Two-step sign-in for the staff who can move money, change accounts or change content.
 *
 * Until the second step is done for THIS sign-in, `gateStaff` hands the rest of the server an
 * account that is only a student. Every permission check reads that role, so there is no list of
 * privileged calls to keep up to date: forgetting one cannot open it.
 *
 * Codes are standard TOTP (RFC 6238). The secret is stored encrypted, recovery codes only as
 * hashes, and a code works once.
 */
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from "node:crypto";

import { ApiError, type Role, type SessionUser } from "../../lib/platform/constants";
import { q1, run, tx, type Db } from "../db/client.server";
import { appSecret, env, isProd } from "../env.server";
import { signToken, verifyToken } from "../security/tokens.server";
import { audit } from "../services/audit.server";
import type { Ctx } from "./ctx.server";

export const MFA_COOKIE = "s2e_staff_2fa";
export const MFA_HOURS = 12;
const PURPOSE = "staff-2fa";
const STEP_SEC = 30;
const MAX_FAILURES = 5;
const LOCK_MINUTES = 15;
const RECOVERY_CODES = 8;
export const MFA_ROLES: readonly Role[] = [
  "superadmin",
  "admin",
  "payment_manager",
  "content_manager",
];

/** Always on for deployments; `STAFF_2FA=required` turns it on elsewhere, such as in tests. */
export const staffMfaEnforced = () => isProd() || env("STAFF_2FA") === "required";
export const needsStaffMfa = (role: Role) => MFA_ROLES.includes(role);

// ── Codes ───────────────────────────────────────────────────────────────────

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32(bytes: Buffer): string {
  let bits = "";
  for (const b of bytes) bits += b.toString(2).padStart(8, "0");
  return (bits.match(/.{1,5}/g) ?? []).map((c) => B32[parseInt(c.padEnd(5, "0"), 2)]).join("");
}

export function totp(secret: Buffer, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac("sha1", secret).update(counter).digest();
  const at = mac[mac.length - 1] & 15;
  return String((mac.readUInt32BE(at) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

export const currentStep = (now = Date.now()) => Math.floor(now / 1000 / STEP_SEC);

/** The time step a code belongs to, or null. A step at or before `lastStep` was already used. */
function matchStep(secret: Buffer, code: string, lastStep: number): number | null {
  const now = currentStep();
  let found: number | null = null;
  for (const step of [now - 1, now, now + 1]) {
    const same = timingSafeEqual(Buffer.from(totp(secret, step)), Buffer.from(code));
    if (same && step > lastStep) found = step;
  }
  return found;
}

const key = () => createHash("sha256").update(`staff-2fa-key:${appSecret()}`).digest();

function seal(secret: Buffer): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([c.update(secret), c.final()]);
  return [iv, c.getAuthTag(), body].map((b) => b.toString("base64url")).join(".");
}

function open(sealed: string): Buffer {
  try {
    const [iv, tag, body] = sealed.split(".").map((p) => Buffer.from(p, "base64url"));
    const d = createDecipheriv("aes-256-gcm", key(), iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(body), d.final()]);
  } catch {
    throw new ApiError(
      503,
      "mfa_unreadable",
      "Two-step sign-in can't be checked because the server key changed. A Superadmin must reset it.",
    );
  }
}

const hashRecovery = (userId: string, code: string) =>
  createHmac("sha256", key())
    .update(`${userId}:${code.toUpperCase().replace(/[^A-Z0-9]/g, "")}`)
    .digest("hex");

function newRecoveryCode(): string {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const part = () => Array.from({ length: 5 }, () => chars[randomInt(chars.length)]).join("");
  return `${part()}-${part()}`;
}

// ── The gate ────────────────────────────────────────────────────────────────

type MfaRow = {
  secret_cipher: string;
  enabled_at: Date | string | null;
  last_step: string | number;
  recovery_hashes: string[];
  failed_count: number;
  locked_until: Date | string | null;
};

const versionOf = (enabledAt: Date | string) => new Date(enabledAt).getTime();

/**
 * The account the rest of the server sees. Staff who still owe the second step come back as a
 * student, with `staffMfa` telling the console which screen to show. An error here also leaves
 * them a student.
 */
export async function gateStaff(
  user: SessionUser,
  cookie: string | undefined,
  sessionKey: string,
): Promise<SessionUser> {
  if (!staffMfaEnforced() || !needsStaffMfa(user.role)) return user;
  const held = (enrolled: boolean): SessionUser => ({
    ...user,
    role: "student",
    staffMfa: { role: user.role, enrolled },
  });
  let row: Pick<MfaRow, "enabled_at"> | null;
  try {
    row = await q1<Pick<MfaRow, "enabled_at">>(
      `select enabled_at from user_mfa where user_id = $1`,
      [user.id],
    );
  } catch (e) {
    console.error("[auth] two-step lookup failed:", (e as Error).message);
    return held(true);
  }
  if (!row?.enabled_at) return held(false);
  const pass = cookie ? verifyToken<{ u: string; s: string; v: number }>(PURPOSE, cookie) : null;
  const done =
    !!pass &&
    !!sessionKey &&
    pass.u === user.id &&
    pass.s === sessionKey &&
    pass.v === versionOf(row.enabled_at);
  return done ? user : held(true);
}

const sessionPass = (ctx: Ctx, userId: string, enabledAt: Date | string) => {
  if (!ctx.sessionKey) throw new ApiError(401, "unauthenticated", "Please sign in again.");
  return {
    cookie: signToken(
      PURPOSE,
      { u: userId, s: ctx.sessionKey, v: versionOf(enabledAt) },
      MFA_HOURS * 3600,
    ),
    maxAge: MFA_HOURS * 3600,
  };
};

function requireHeld(ctx: Ctx) {
  const user = ctx.user;
  if (!user) throw new ApiError(401, "unauthenticated", "Please sign in to continue.");
  if (!user.staffMfa)
    throw new ApiError(409, "mfa_not_needed", "Two-step sign-in is not waiting on this account.");
  return { user, staff: user.staffMfa };
}

// ── Setting up ──────────────────────────────────────────────────────────────

/** A new secret to scan. Nothing counts until a code from it is confirmed. */
export async function startStaffMfa(ctx: Ctx): Promise<{ secret: string; uri: string }> {
  const { user, staff } = requireHeld(ctx);
  if (staff.enrolled) throw new ApiError(409, "mfa_enabled", "Two-step sign-in is already set up.");
  const secret = randomBytes(20);
  const saved = await run(
    `insert into user_mfa (user_id, secret_cipher) values ($1, $2)
     on conflict (user_id) do update
       set secret_cipher = excluded.secret_cipher, last_step = 0, recovery_hashes = '{}'
       where user_mfa.enabled_at is null
     returning user_id`,
    [user.id, seal(secret)],
  );
  if (!saved) throw new ApiError(409, "mfa_enabled", "Two-step sign-in is already set up.");
  const text = base32(secret);
  const label = encodeURIComponent(`Study2Earn:${user.email}`);
  return {
    secret: text,
    uri: `otpauth://totp/${label}?secret=${text}&issuer=Study2Earn&algorithm=SHA1&digits=6&period=${STEP_SEC}`,
  };
}

type Outcome =
  | { ok: true; enabledAt: Date | string; usedRecovery: boolean; recovery?: string[]; left: number }
  | { ok: false; error: ApiError };

async function lockedRow(db: Db, userId: string): Promise<MfaRow | undefined> {
  const r = await db.query<MfaRow>(`select * from user_mfa where user_id = $1 for update`, [
    userId,
  ]);
  return r.rows[0];
}

/** Checks one code. Failures are returned, not thrown, so the count of them is saved. */
async function check(userId: string, raw: string, enrolling: boolean): Promise<Outcome> {
  const typed = String(raw ?? "").trim();
  return tx(async (db): Promise<Outcome> => {
    const row = await lockedRow(db, userId);
    if (!row || Boolean(row.enabled_at) === enrolling)
      return {
        ok: false,
        error: new ApiError(409, "mfa_state", "Start two-step sign-in again."),
      };
    if (row.locked_until && new Date(row.locked_until).getTime() > Date.now())
      return {
        ok: false,
        error: new ApiError(
          429,
          "locked",
          `Too many wrong codes. Try again in ${LOCK_MINUTES} minutes.`,
        ),
      };

    const digits = typed.replace(/\s+/g, "");
    if (/^\d{6}$/.test(digits)) {
      const step = matchStep(open(row.secret_cipher), digits, Number(row.last_step));
      if (step !== null) {
        const recovery = enrolling
          ? Array.from({ length: RECOVERY_CODES }, newRecoveryCode)
          : undefined;
        const hashes = recovery?.map((c) => hashRecovery(userId, c)) ?? row.recovery_hashes;
        const r = await db.query<{ enabled_at: Date | string }>(
          `update user_mfa
              set last_step = $2, failed_count = 0, locked_until = null, recovery_hashes = $3,
                  enabled_at = coalesce(enabled_at, date_trunc('milliseconds', now()))
            where user_id = $1 returning enabled_at`,
          [userId, step, hashes],
        );
        return {
          ok: true,
          enabledAt: r.rows[0].enabled_at,
          usedRecovery: false,
          recovery,
          left: hashes.length,
        };
      }
    } else if (!enrolling && typed.length >= 10 && typed.length <= 20) {
      const hash = hashRecovery(userId, typed);
      if (row.recovery_hashes.includes(hash)) {
        await db.query(
          `update user_mfa set recovery_hashes = array_remove(recovery_hashes, $2),
                  failed_count = 0, locked_until = null where user_id = $1`,
          [userId, hash],
        );
        return {
          ok: true,
          enabledAt: row.enabled_at!,
          usedRecovery: true,
          left: row.recovery_hashes.length - 1,
        };
      }
    }

    const failures = row.failed_count + 1;
    const lock = failures >= MAX_FAILURES;
    await db.query(
      `update user_mfa set failed_count = $2,
              locked_until = case when $3::boolean then now() + interval '${LOCK_MINUTES} minutes' end
        where user_id = $1`,
      [userId, lock ? 0 : failures, lock],
    );
    return {
      ok: false,
      error: lock
        ? new ApiError(429, "locked", `Too many wrong codes. Try again in ${LOCK_MINUTES} minutes.`)
        : new ApiError(400, "bad_code", "That code is not right. Check the newest one and retry."),
    };
  });
}

async function finish(ctx: Ctx, code: string, enrolling: boolean) {
  const { user } = requireHeld(ctx);
  const out = await check(user.id, code, enrolling);
  if (!out.ok) {
    await audit(
      ctx,
      out.error.code === "locked" ? "auth.2fa_locked" : "auth.2fa_failed",
      { type: "user", id: user.id },
      "Two-step sign-in code refused",
    );
    throw out.error;
  }
  await audit(
    ctx,
    enrolling ? "auth.2fa_enabled" : out.usedRecovery ? "auth.2fa_recovery_used" : "auth.2fa_ok",
    { type: "user", id: user.id },
    enrolling
      ? "Two-step sign-in set up"
      : out.usedRecovery
        ? `Signed in with a recovery code; ${out.left} left`
        : "Two-step sign-in completed",
  );
  return {
    ...sessionPass(ctx, user.id, out.enabledAt),
    recoveryCodes: out.recovery ?? null,
    recoveryLeft: out.left,
  };
}

/** Confirms the first code and returns the recovery codes, which are shown only this once. */
export const confirmStaffMfa = (ctx: Ctx, code: string) => finish(ctx, code, true);
export const verifyStaffMfa = (ctx: Ctx, code: string) => finish(ctx, code, false);

/**
 * Lets a member of staff set up a new phone. Only a Superadmin who has completed their own second
 * step reaches this, since anyone else is a student here. All that account's sessions end.
 */
export async function resetStaffMfa(ctx: Ctx, userId: string) {
  if (!ctx.user) throw new ApiError(401, "unauthenticated", "Please sign in to continue.");
  if (ctx.user.role !== "superadmin")
    throw new ApiError(403, "forbidden", "Only a Superadmin can reset two-step sign-in.");
  const removed = await tx(async (db) => {
    const r = await db.query<{ user_id: string }>(
      `delete from user_mfa where user_id = $1 returning user_id`,
      [userId],
    );
    await db.query(`delete from sessions where user_id = $1`, [userId]);
    return r.rows.length > 0;
  });
  await audit(
    ctx,
    "auth.2fa_reset",
    { type: "user", id: userId },
    removed
      ? "Two-step sign-in reset; sessions ended"
      : "Two-step reset asked for; none was set up",
  );
  return { reset: removed };
}
