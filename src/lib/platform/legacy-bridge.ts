/**
 * Keeps the browser-only prototype account (header, wallet, dashboard) and the real server
 * account (blog, past exams, CMS) pointing at the same person.
 *
 *  - server → browser: when a server session exists, the legacy session is created/updated to match
 *    (the server's role always wins — a browser record can never grant itself more).
 *  - browser → server: a legacy email+password sign-in/sign-up also tries to open the server
 *    session. If that isn't possible (e.g. the account only exists in this browser) nothing breaks:
 *    the first feature that needs a real account asks the person to sign in or create one.
 */
import { loginFn, logoutFn, registerFn } from "@/lib/api/auth.functions";
import { DEMO_ADMIN_USER, DEMO_DEV_USER, DEMO_USER, type AuthUser } from "@/lib/auth-data";
import {
  findRegisteredUser,
  readAuth,
  saveRegisteredUser,
  signIn as legacySignIn,
  signOut as legacySignOut,
} from "@/lib/auth-store";
import type { SessionUser } from "./constants";

const MIRROR_KEY = "study2earn-session-mirrored";
export const SERVER_SESSION_EVENT = "study2earn:server-session-changed";

const PRIVILEGED_IDS = new Set([DEMO_USER.id, DEMO_ADMIN_USER.id, DEMO_DEV_USER.id]);

export function notifyServerSessionChanged() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(SERVER_SESSION_EVENT));
}

function freshId() {
  return `STU-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`.toUpperCase();
}

/** Make the browser-side session describe the signed-in server user. */
export function mirrorToLegacy(u: SessionUser) {
  const serverAdmin = u.role === "admin";
  const current = readAuth();

  if (
    current.loggedIn &&
    current.user &&
    current.user.email.toLowerCase() === u.email.toLowerCase()
  ) {
    // Same person already signed in here: keep their browser record, but never let it claim admin
    // power the server doesn't back.
    const cu = current.user;
    const claimsAdmin = cu.role === "admin" || cu.role === "developer" || PRIVILEGED_IDS.has(cu.id);
    if (claimsAdmin && !serverAdmin) {
      const fixed: AuthUser = {
        ...cu,
        role: "student",
        id: PRIVILEGED_IDS.has(cu.id) ? freshId() : cu.id,
      };
      saveRegisteredUser(fixed);
      legacySignIn(fixed);
    }
    return;
  }

  const existing = findRegisteredUser(u.email);
  let id = existing?.id ?? u.legacyId ?? freshId();
  if (PRIVILEGED_IDS.has(id) && !serverAdmin) id = freshId();
  const user: AuthUser = {
    ...(existing ?? { xp: 50, studyTrack: "natural" as const }),
    id,
    name: u.name,
    email: u.email,
    university: u.university ?? existing?.university ?? "",
    department: u.department ?? existing?.department,
    avatarUrl: u.avatarUrl ?? existing?.avatarUrl,
    role: serverAdmin ? "admin" : "student",
  };
  saveRegisteredUser(user);
  legacySignIn(user);
  try {
    localStorage.setItem(MIRROR_KEY, u.email.toLowerCase());
  } catch {
    /* ignore */
  }
}

/** True when the current browser session was created from a server session (same person). */
export function wasMirrored(): boolean {
  try {
    const mirrored = localStorage.getItem(MIRROR_KEY);
    const cur = readAuth();
    return !!mirrored && cur.loggedIn && cur.user?.email.toLowerCase() === mirrored;
  } catch {
    return false;
  }
}

export function endMirroredSession() {
  try {
    localStorage.removeItem(MIRROR_KEY);
  } catch {
    /* ignore */
  }
  legacySignOut();
}

/** After a browser sign-in with a password, also open the real session if the credentials match. */
export async function linkServerLogin(
  email: string,
  password: string,
): Promise<SessionUser | null> {
  try {
    const r = await loginFn({ data: { email, password } });
    if (r.ok) {
      mirrorToLegacy(r.data.user);
      notifyServerSessionChanged();
      return r.data.user;
    }
  } catch {
    /* offline etc. — the browser account still works */
  }
  return null;
}

/** After a browser sign-up with a password, create the real account (or sign in if it exists). */
export async function linkServerSignup(input: {
  name: string;
  email: string;
  password: string;
  university?: string | null;
  department?: string | null;
  legacyId?: string | null;
}): Promise<boolean> {
  try {
    const r = await registerFn({ data: input });
    if (r.ok) {
      notifyServerSessionChanged();
      return true;
    }
    if (r.error.status === 409) return Boolean(await linkServerLogin(input.email, input.password));
  } catch {
    /* ignore */
  }
  return false;
}

export async function endServerSession() {
  try {
    localStorage.removeItem(MIRROR_KEY);
  } catch {
    /* ignore */
  }
  try {
    await logoutFn();
  } catch {
    /* ignore */
  }
  notifyServerSessionChanged();
}
