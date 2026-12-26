import { useHydrated } from "@tanstack/react-router";
import { useCallback, useMemo, useSyncExternalStore } from "react";

import { useServerWallet } from "@/hooks/use-server-account";
import { loginFn, registerFn } from "@/lib/api/auth.functions";
import { defaultSession, type AuthSession, type AuthUser, type StudyTrack } from "@/lib/auth-data";
import {
  findRegisteredUser,
  readAuth,
  signOut as storeSignOut,
  subscribeAuth,
  updateUser as storeUpdateUser,
} from "@/lib/auth-store";
import {
  endServerSession,
  mirrorToLegacy,
  notifyServerSessionChanged,
} from "@/lib/platform/legacy-bridge";
import type { SessionUser } from "@/lib/platform/constants";

let cachedSession: AuthSession | null = null;

function refreshAuthCache() {
  cachedSession = readAuth();
}

function subscribe(callback: () => void) {
  refreshAuthCache();
  return subscribeAuth(() => {
    refreshAuthCache();
    callback();
  });
}

// Read on first use, so a page opened by client navigation never starts out "signed out".
function getSnapshot() {
  if (cachedSession === null) refreshAuthCache();
  return cachedSession as AuthSession;
}

function getServerSnapshot() {
  return defaultSession;
}

export type AuthAttempt =
  | { success: true; user: SessionUser; needsEmailVerification?: boolean }
  | { success: false; error: string; code: string };

const OFFLINE: AuthAttempt = {
  success: false,
  code: "network",
  error: "Couldn't reach the server. Check your connection and try again.",
};

export type SignUpInput = {
  name: string;
  email: string;
  password: string;
  university: string;
  department?: string;
  studyTrack?: StudyTrack;
  referralCode?: string;
};

export function useAuth() {
  const session = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  // False in the server's HTML and during hydration: nobody knows yet whether you are signed in.
  const ready = useHydrated();
  const { wallet } = useServerWallet();
  // XP is never stored in the browser: every screen shows the server's ledger balance.
  const xp = wallet?.balance ?? 0;
  const user = useMemo<AuthUser | null>(
    () => (session.user ? { ...session.user, xp } : null),
    [session.user, xp],
  );

  const authenticate = useCallback(async (email: string, password: string) => {
    try {
      const r = await loginFn({ data: { email: email.trim(), password } });
      if (!r.ok)
        return { success: false, error: r.error.message, code: r.error.code } as AuthAttempt;
      mirrorToLegacy(r.data.user);
      notifyServerSessionChanged();
      return { success: true, user: r.data.user } as AuthAttempt;
    } catch {
      return OFFLINE;
    }
  }, []);

  const signUp = useCallback(async (data: SignUpInput): Promise<AuthAttempt> => {
    // Keep the id this browser already uses, so study sets saved under it stay with the account.
    const known = findRegisteredUser(data.email);
    try {
      const r = await registerFn({
        data: {
          name: data.name.trim(),
          email: data.email.trim(),
          password: data.password,
          university: data.university.trim() || null,
          department: data.department?.trim() || null,
          legacyId: known?.id ?? null,
          referralCode: data.referralCode?.trim() || null,
        },
      });
      if (!r.ok) return { success: false, error: r.error.message, code: r.error.code };
      if (r.data.needsEmailVerification) {
        return { success: true, user: r.data.user, needsEmailVerification: true };
      }
      mirrorToLegacy(r.data.user);
      if (data.studyTrack) storeUpdateUser({ studyTrack: data.studyTrack });
      notifyServerSessionChanged();
      return { success: true, user: r.data.user };
    } catch {
      return OFFLINE;
    }
  }, []);

  const signOut = useCallback(() => {
    storeSignOut();
    void endServerSession();
  }, []);

  const updateProfile = useCallback((patch: Partial<AuthUser>) => {
    storeUpdateUser(patch);
  }, []);

  return {
    ready,
    loggedIn: session.loggedIn,
    user,
    authenticate,
    signUp,
    signOut,
    updateProfile,
  };
}
