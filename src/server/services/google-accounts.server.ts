/** Which account a person who proved a Google identity signs into. */
import { ApiError, type SessionUser } from "../../lib/platform/constants";
import type { Ctx } from "../auth/ctx.server";
import { createSession, destroyUserSessions } from "../auth/session.server";
import { getDb, q1, run } from "../db/client.server";
import { plainText } from "../html/sanitize.server";
import { audit } from "./audit.server";
import { credit } from "./ledger.server";
import { earningRules } from "./money-settings.server";
import { creditSignup } from "./referrals.server";
import { getSetting } from "./settings.server";

export type GoogleProfile = { sub: string; email: string; name?: string; picture?: string };

type Account = {
  id: string;
  status: string;
  google_sub: string | null;
  email_verified: boolean;
  avatar_url: string | null;
};

const COLS = "id, status, google_sub, email_verified, avatar_url";

/** Sign in (creating the account the first time). Google has already verified the email. */
export async function signInWithGoogle(ctx: Ctx, profile: GoogleProfile, referralCode?: string) {
  const email = profile.email.trim().toLowerCase();
  const avatar = profile.picture ?? null;
  let account = await q1<Account>(`select ${COLS} from users where google_sub = $1`, [profile.sub]);
  let created = false;
  let takenOver = false;

  if (!account) {
    account = await q1<Account>(`select ${COLS} from users where lower(email) = $1`, [email]);
    if (account) {
      if (account.status !== "active")
        throw new ApiError(403, "suspended", "This account has been suspended. Contact support.");
      if (account.google_sub)
        throw new ApiError(409, "other_google", "This email is linked to another Google account.");
      // Nobody ever proved the address on this account was theirs, so whoever set its password
      // may not be this person: the password and any open sessions go.
      takenOver = !account.email_verified;
      await run(
        `update users set google_sub = $2, email_verified = true,
                avatar_url = coalesce(avatar_url, $3),
                password_hash = case when email_verified then password_hash end
          where id = $1`,
        [account.id, profile.sub, avatar],
      );
      if (takenOver) await destroyUserSessions(account.id);
    }
  } else if (account.status === "active" && !account.avatar_url && avatar) {
    await run(`update users set avatar_url = $2 where id = $1 and avatar_url is null`, [
      account.id,
      avatar,
    ]);
  }

  if (!account) {
    if (!(await getSetting("features")).registrationOpen)
      throw new ApiError(403, "closed", "New registrations are closed right now.");
    const name = plainText(profile.name ?? "", 80) || email.split("@")[0];
    account = (await q1<Account>(
      `insert into users (email, name, role, google_sub, email_verified, avatar_url)
       values ($1, $2, 'student', $3, true, $4) returning ${COLS}`,
      [email, name, profile.sub, avatar],
    ))!;
    created = true;
    const { welcomeXp } = await earningRules();
    if (welcomeXp > 0) {
      await credit(await getDb(), account.id, welcomeXp, "welcome", "signup", "Welcome bonus");
    }
    if (referralCode) await creditSignup({ id: account.id, email }, referralCode);
  }

  if (account.status !== "active")
    throw new ApiError(403, "suspended", "This account has been suspended. Contact support.");

  const session = await createSession(account.id, {
    ipHash: ctx.ipHash,
    userAgent: ctx.userAgent,
  });
  await audit(
    { user: null, ipHash: ctx.ipHash },
    created ? "auth.register" : "auth.login",
    { type: "user", id: account.id },
    created ? `New account ${email} (Google)` : "Signed in with Google",
  );
  return session;
}

/** Disconnect Google from an account only if it already has a password (prevents lockout). */
export async function unlinkGoogle(ctx: Ctx, user: SessionUser): Promise<void> {
  const row = await q1<{ google_sub: string | null; password_hash: string | null }>(
    `select google_sub, password_hash from users where id = $1`,
    [user.id],
  );
  if (!row?.google_sub) return;
  if (!row.password_hash) {
    throw new ApiError(
      400,
      "password_required",
      "Set a password before disconnecting Google so you don't get locked out.",
    );
  }
  await run(`update users set google_sub = null, updated_at = now() where id = $1`, [user.id]);
  await audit(ctx, "auth.google_unlinked", { type: "user", id: user.id }, "Google sign-in removed");
}
