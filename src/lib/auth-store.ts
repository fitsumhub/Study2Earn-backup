import { readAdminData, writeAdminData } from "@/lib/admin-store";
import { defaultSession, type AuthSession, type AuthUser } from "@/lib/auth-data";

/**
 * What the browser remembers about who is signed in: a display copy of the server account. It holds
 * no password and no XP. The server session (an HttpOnly cookie) is what actually signs people in,
 * and balances always come from the server's ledger.
 */
const STORAGE_KEY = "study2earn-auth";
const REGISTERED_USERS_KEY = "study2earn-registered-users";
const REMEMBER_EMAIL_KEY = "study2earn-remember-email";

/** Strip anything that must never be kept in the browser (old builds stored both). */
function clean(user: AuthUser): AuthUser {
  const { passwordHash: _secret, ...rest } = user as AuthUser & { passwordHash?: string };
  return { ...rest, xp: 0 };
}

/** Accounts this browser has seen. Test accounts are no longer built into the app. */
export const DEFAULT_REGISTERED_USERS: AuthUser[] = [];

export function readRegisteredUsers(): AuthUser[] {
  if (typeof window === "undefined") return DEFAULT_REGISTERED_USERS;
  try {
    const parsed = JSON.parse(localStorage.getItem(REGISTERED_USERS_KEY) || "[]");
    return Array.isArray(parsed) ? parsed.map(clean) : DEFAULT_REGISTERED_USERS;
  } catch {
    return DEFAULT_REGISTERED_USERS;
  }
}

/** Rewrite older records without their stored password and XP. Safe to run on every load. */
export function scrubStoredSecrets() {
  if (typeof window === "undefined") return;
  try {
    for (const key of [STORAGE_KEY, REGISTERED_USERS_KEY]) {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      const next = Array.isArray(parsed)
        ? parsed.map(clean)
        : parsed?.user
          ? { ...parsed, user: clean(parsed.user) }
          : parsed;
      const text = JSON.stringify(next);
      if (text !== raw) localStorage.setItem(key, text);
    }
  } catch {
    // Unreadable records are replaced the next time someone signs in.
  }
}

export function saveRegisteredUser(input: AuthUser) {
  if (typeof window === "undefined") return;
  const user = clean(input);
  try {
    const users = readRegisteredUsers();
    const index = users.findIndex(
      (u) =>
        u.id === user.id ||
        (u.email && user.email && u.email.toLowerCase() === user.email.toLowerCase()),
    );
    let updated: AuthUser[];
    if (index >= 0) {
      updated = [...users];
      updated[index] = { ...users[index], ...user };
    } else {
      updated = [user, ...users];
    }
    localStorage.setItem(REGISTERED_USERS_KEY, JSON.stringify(updated));

    // Also register in admin student store if not present
    const adminData = readAdminData();
    if (!adminData.users.some((u) => u.id === user.id)) {
      writeAdminData({
        ...adminData,
        users: [
          {
            id: user.id,
            name: user.name,
            university: user.university || "Ethiopian Student",
            program:
              user.department ||
              (user.studyTrack === "natural" ? "Natural Science" : "Social Science"),
            status: "active",
            joined: "Today",
            xp: user.xp,
          },
          ...adminData.users,
        ],
      });
    }
  } catch {
    // Ignore storage errors
  }
}

export function findRegisteredUser(email: string): AuthUser | undefined {
  const wanted = email.trim().toLowerCase();
  return readRegisteredUsers().find((u) => u.email?.toLowerCase() === wanted);
}

export function getRememberedEmail(): string {
  if (typeof window === "undefined") return "";
  try {
    return localStorage.getItem(REMEMBER_EMAIL_KEY) || "";
  } catch {
    return "";
  }
}

export function setRememberedEmail(email: string) {
  if (typeof window === "undefined") return;
  try {
    if (email.trim()) {
      localStorage.setItem(REMEMBER_EMAIL_KEY, email.trim());
    } else {
      localStorage.removeItem(REMEMBER_EMAIL_KEY);
    }
  } catch {
    // ignore
  }
}

export function readAuth(): AuthSession {
  if (typeof window === "undefined") return defaultSession;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultSession;
    const parsed = JSON.parse(raw) as AuthSession;
    return parsed.loggedIn && parsed.user
      ? { loggedIn: true, user: clean(parsed.user) }
      : defaultSession;
  } catch {
    return defaultSession;
  }
}

export function writeAuth(session: AuthSession) {
  const safe = session.user ? { ...session, user: clean(session.user) } : session;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(safe));
  window.dispatchEvent(new Event("auth-change"));
}

export function isAuthenticated() {
  return readAuth().loggedIn;
}

/** Record who is signed in. Only call this for a user the server has just confirmed. */
export function signIn(user: AuthUser) {
  writeAuth({ loggedIn: true, user });
}

export function signOut() {
  writeAuth(defaultSession);
}

/** Merges a partial patch into the signed-in user's profile and synchronizes across all platform stores. */
export function updateUser(patch: Partial<AuthUser>) {
  const session = readAuth();
  if (!session.loggedIn || !session.user) return;
  const updatedUser: AuthUser = { ...session.user, ...patch };
  writeAuth({ loggedIn: true, user: updatedUser });
  saveRegisteredUser(updatedUser);

  // Sync to admin student management store if user has a corresponding row
  if (typeof window !== "undefined") {
    try {
      const adminData = readAdminData();
      let changed = false;
      const updatedUsers = adminData.users.map((u) => {
        if (u.id === updatedUser.id) {
          changed = true;
          return {
            ...u,
            name: updatedUser.name,
            university: updatedUser.university,
            program: updatedUser.department || u.program,
          };
        }
        return u;
      });
      if (changed) {
        writeAdminData({ ...adminData, users: updatedUsers });
      }
    } catch {
      // Ignore if admin store is not initialized
    }
    window.dispatchEvent(new CustomEvent("profile-updated", { detail: updatedUser }));
  }
}

export function subscribeAuth(cb: () => void) {
  // "storage" covers a sign-in or sign-out made in another tab.
  const other = (e: StorageEvent) => {
    if (e.key === null || e.key === STORAGE_KEY) cb();
  };
  window.addEventListener("auth-change", cb);
  window.addEventListener("storage", other);
  return () => {
    window.removeEventListener("auth-change", cb);
    window.removeEventListener("storage", other);
  };
}
