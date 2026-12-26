import { useQuery } from "@tanstack/react-query";
import { AlertCircle, Loader2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { GoogleLogo } from "@/components/google-logo";
import { useLang } from "@/hooks/use-lang";
import { authProvidersFn } from "@/lib/api/auth.functions";
import { unwrap } from "@/lib/api/client";

const FAILURES_EN: Record<string, string> = {
  failed: "Google sign-in did not work. Please try again.",
  cancelled: "Google sign-in was cancelled.",
  access_denied: "Google sign-in was cancelled.",
  unavailable: "Google sign-in is not set up on this site yet.",
  suspended: "This account has been suspended. Contact support.",
  closed: "New registrations are closed right now.",
  other_google: "This email is linked to another Google account.",
  exchange_failed: "Could not complete Google sign-in. Please try again.",
  session_verification_failed: "Your sign-in session could not be verified. Please try again.",
  verification_failed: "This sign-in or verification link is invalid or has expired. Please try again.",
  missing_code: "The sign-in callback was incomplete. Please try signing in again.",
  auth_unavailable: "Authentication service is temporarily unavailable. Please try again.",
  invalid_token: "Your sign-in session could not be verified. Please try again.",
  missing_email: "No email address was returned by your sign-in provider.",
};

const FAILURES_AM: Record<string, string> = {
  failed: "በGoogle መግባት አልተሳካም። እባክዎ እንደገና ይሞክሩ።",
  cancelled: "በGoogle መግባት ተሰርዟል።",
  access_denied: "በGoogle መግባት ተሰርዟል።",
  unavailable: "በGoogle መግባት በዚህ ጣቢያ ላይ ገና አልተዘጋጀም።",
  suspended: "ይህ መለያ ታግዷል። እባክዎ ድጋፍን ያግኙ።",
  closed: "አዲስ ምዝገባ በአሁኑ ጊዜ ዝግ ነው።",
  other_google: "ይህ ኢሜይል ከሌላ የGoogle መለያ ጋር ተያይዟል።",
  exchange_failed: "የGoogle መግባትን ማጠናቀቅ አልተቻለም። እባክዎ እንደገና ይሞክሩ።",
  session_verification_failed: "የመግቢያ ክፍለ ጊዜዎን ማረጋገጥ አልተቻለም። እባክዎ እንደገና ይሞክሩ።",
  verification_failed: "ይህ የመግቢያ ወይም የማረጋገጫ አገናኝ ልክ ያልሆነ ወይም ጊዜው ያለፈበት ነው።",
  missing_code: "የመግቢያ መልስ አገናኙ ሙሉ አይደለም። እባክዎ እንደገና ይሞክሩ።",
  auth_unavailable: "የማረጋገጫ አገልግሎቱ ለጊዜው አይገኝም። እባክዎ እንደገና ይሞክሩ።",
  invalid_token: "የመግቢያ ክፍለ ጊዜዎን ማረጋገጥ አልተቻለም። እባክዎ እንደገና ይሞክሩ።",
  missing_email: "ከመግቢያ አቅራቢው ምንም የኢሜይል አድራሻ አልተገኘም።",
};

/**
 * "Continue with Google", shown only when the server has Google credentials. It is a plain link:
 * the sign-in happens on the server, which then sends the person back signed in.
 */
export function GoogleButton({
  label,
  redirectTo,
  referralCode,
  useCurrentPath = false,
  dividerLabel,
}: {
  label: string;
  redirectTo?: string;
  referralCode?: string;
  /** When used inside a modal on any page, return to that page after Google sign-in. */
  useCurrentPath?: boolean;
  /** Optional divider text rendered below the button only when Google sign-in is enabled. */
  dividerLabel?: string;
}) {
  const { lang } = useLang();
  const [loc, setLoc] = useState({ search: "", href: "" });
  const [dismissed, setDismissed] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const resetTimer = useRef<number | null>(null);

  useEffect(() => {
    setLoc({
      search: window.location.search,
      href: `${window.location.pathname}${window.location.search}`,
    });
    setDismissed(false);
    // Reset loading state if the user navigates back from Google (bfcache restore).
    const onPageShow = () => setRedirecting(false);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      window.removeEventListener("pageshow", onPageShow);
      if (resetTimer.current) window.clearTimeout(resetTimer.current);
    };
  }, []);

  const providers = useQuery({
    queryKey: ["auth-providers"],
    queryFn: () => unwrap(authProvidersFn()),
    staleTime: 5 * 60_000,
  });
  const params = new URLSearchParams(loc.search);
  const failureKey = params.get("google") ?? params.get("error") ?? "";
  const failureMap = lang === "am" ? FAILURES_AM : FAILURES_EN;
  const failure = dismissed ? undefined : failureMap[failureKey];
  const carried = new URLSearchParams();
  const next = redirectTo ?? params.get("redirect") ?? (useCurrentPath && loc.href ? loc.href : "");
  const ref = referralCode ?? params.get("ref") ?? "";
  if (next) carried.set("redirect", next);
  if (ref) carried.set("ref", ref);

  // Prevent double-taps on slow mobile links from overwriting the PKCE flow cookie mid-redirect.
  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (redirecting) {
      e.preventDefault();
      return;
    }
    setRedirecting(true);
    if (resetTimer.current) window.clearTimeout(resetTimer.current);
    resetTimer.current = window.setTimeout(() => setRedirecting(false), 12_000);
  };

  return (
    <>
      {failure && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span className="flex-1">{failure}</span>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="Dismiss message"
            className="-m-1 rounded p-1 text-rose-600 transition hover:bg-rose-100 hover:text-rose-900 dark:text-rose-300 dark:hover:bg-rose-900/50"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}
      {providers.data?.google && (
        <>
          <a
            href={`/api/auth/google${carried.size ? `?${carried}` : ""}`}
            onClick={handleClick}
            aria-busy={redirecting}
            className={
              redirecting
                ? "flex min-h-11 w-full cursor-wait items-center justify-center gap-2.5 rounded-xl border border-sky-300 bg-slate-50 py-3 text-sm font-bold text-slate-600 opacity-85 transition dark:border-sky-700 dark:bg-slate-800/80 dark:text-slate-300"
                : "flex min-h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-slate-300 bg-white py-3 text-sm font-bold text-slate-800 shadow-2xs transition hover:border-sky-400 hover:bg-slate-50 active:scale-[0.99] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            }
          >
            {redirecting ? <Loader2 className="size-5 shrink-0 animate-spin text-sky-600" /> : <GoogleLogo />}
            <span>{redirecting ? "Redirecting to Google…" : label}</span>
          </a>
          {dividerLabel && (
            <div className="relative flex items-center py-0.5" aria-hidden="true">
              <div className="flex-1 border-t border-slate-200 dark:border-slate-700" />
              <span className="px-3 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {dividerLabel}
              </span>
              <div className="flex-1 border-t border-slate-200 dark:border-slate-700" />
            </div>
          )}
        </>
      )}
    </>
  );
}
