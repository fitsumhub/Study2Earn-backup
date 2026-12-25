/**
 * The server account is the real one. The browser keeps a display copy of it (name, university,
 * avatar) that the header, dashboard and study tools read; `mirrorToLegacy` writes that copy.
 */
import { loginFn, logoutFn } from "@/lib/api/auth.functions";
import type { AuthUser } from "@/lib/auth-data";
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

/** Ids older builds used for built-in admin accounts; a student's record must not carry one. */
const PRIVILEGED_IDS = new Set(["STU-8842", "ADM-001", "DEV-007"]);

export function notifyServerSessionChanged() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(SERVER_SESSION_EVENT));
}

function freshId() {
  return `STU-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`.toUpperCase();
}

/** Make the browser-side session describe the signed-in server user. */
export function mirrorToLegacy(u: SessionUser) {
  const serverAdmin = u.role === "admin" || u.role === "superadmin";
  const serverRole = u.role;
  const current = readAuth();

  if (
    current.loggedIn &&
    current.user &&
    current.user.email.toLowerCase() === u.email.toLowerCase()
  ) {
    // Same person already signed in here: keep their browser record, but never let it claim higher
    // power than the server backs.
    const cu = current.user;
    const claimsAdmin =
      cu.role === "superadmin" ||
      cu.role === "admin" ||
      cu.role === "developer" ||
      PRIVILEGED_IDS.has(cu.id);
    if ((claimsAdmin && !serverAdmin) || cu.role !== serverRole) {
      const fixed: AuthUser = {
        ...cu,
        role: serverRole,
        id: PRIVILEGED_IDS.has(cu.id) && !serverAdmin ? freshId() : cu.id,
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
    ...(existing ?? { xp: 0, studyTrack: "natural" as const }),
    id,
    name: u.name,
    email: u.email,
    university: u.university ?? existing?.university ?? "",
    department: u.department ?? existing?.department,
    avatarUrl: u.avatarUrl ?? existing?.avatarUrl,
    role: serverRole,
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

/** Sign in on the server with a password and mirror the account. Null when it is refused. */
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
    /* offline etc. */
  }
  return null;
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
