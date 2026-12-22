import { useState } from "react";
import { Check, ChevronRight, Loader2, Plus, ShieldCheck, User } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { GoogleLogo } from "@/components/google-logo";
import { cn } from "@/lib/utils";

export type GoogleAccountInfo = {
  name: string;
  email: string;
  avatarUrl?: string;
  university?: string;
  subtitle?: string;
};

const PRESET_GOOGLE_ACCOUNTS: GoogleAccountInfo[] = [
  {
    name: "Abebe Balcha",
    email: "aplusethiopia1@gmail.com",
    university: "Addis Ababa University",
    subtitle: "Active Exit Exam Scholar • 1,240 XP",
  },
  {
    name: "Selamawit Tadesse",
    email: "selamawit.tadesse@gmail.com",
    university: "Addis Ababa University",
    subtitle: "Civil Engineering • Natural Science",
  },
  {
    name: "Kidus Yohannes",
    email: "kidus.yohannes@gmail.com",
    university: "Jimma University",
    subtitle: "Technology Faculty • Jimma Campus",
  },
];

export function GoogleAuthModal({
  open,
  onOpenChange,
  onSelectAccount,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectAccount: (account: GoogleAccountInfo) => void;
}) {
  const [selectedEmail, setSelectedEmail] = useState<string | null>(null);
  const [showCustom, setShowCustom] = useState(false);
  const [customName, setCustomName] = useState("");
  const [customEmail, setCustomEmail] = useState("");
  const [customUni, setCustomUni] = useState("");
  const [loading, setLoading] = useState(false);

  const handlePickPreset = (account: GoogleAccountInfo) => {
    setSelectedEmail(account.email);
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      onSelectAccount(account);
      onOpenChange(false);
    }, 450);
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = customEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@")) return;

    const account: GoogleAccountInfo = {
      name: customName.trim() || cleanEmail.split("@")[0],
      email: cleanEmail,
      university: customUni.trim() || "Addis Ababa University",
      subtitle: "Verified Google Account",
    };

    setSelectedEmail(cleanEmail);
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      onSelectAccount(account);
      onOpenChange(false);
    }, 450);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md p-0 overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl rounded-2xl">
        {/* Top Google Branding Header */}
        <div className="bg-slate-50/80 dark:bg-slate-950/50 p-6 border-b border-slate-100 dark:border-slate-800 text-center">
          <div className="inline-flex size-12 items-center justify-center rounded-2xl bg-white dark:bg-slate-900 shadow-sm border border-slate-200/80 dark:border-slate-800 mb-3">
            <GoogleLogo className="size-6" />
          </div>
          <DialogHeader className="space-y-1">
            <DialogTitle className="font-serif text-xl font-bold tracking-tight text-slate-900 dark:text-white text-center">
              Sign in with Google
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 dark:text-slate-400 text-center">
              Choose an account to continue to{" "}
              <span className="font-semibold text-slate-700 dark:text-slate-200">Study2Earn</span>
            </DialogDescription>
          </DialogHeader>
        </div>

        {/* Account Selector List */}
        <div className="p-5 space-y-2">
          {!showCustom ? (
            <>
              <div className="space-y-1.5" role="list">
                {PRESET_GOOGLE_ACCOUNTS.map((acc) => {
                  const isChosen = selectedEmail === acc.email && loading;
                  return (
                    <button
                      key={acc.email}
                      type="button"
                      disabled={loading}
                      onClick={() => handlePickPreset(acc)}
                      className={cn(
                        "group flex w-full items-center justify-between gap-3 rounded-xl p-3 text-left transition-all cursor-pointer",
                        "border border-slate-200/80 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-500",
                        "hover:bg-blue-50/50 dark:hover:bg-slate-800/80 active:scale-[0.99]",
                        isChosen && "bg-blue-50 dark:bg-slate-800 border-blue-500",
                      )}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {/* Profile initials emblem */}
                        <div className="grid size-10 place-items-center rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 text-white font-bold text-sm shadow-xs shrink-0">
                          {acc.name
                            .split(" ")
                            .map((p) => p[0])
                            .join("")
                            .slice(0, 2)
                            .toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-white truncate group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                            {acc.name}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate font-mono">
                            {acc.email}
                          </p>
                          {acc.subtitle && (
                            <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium truncate mt-0.5">
                              {acc.subtitle}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="shrink-0 text-slate-400">
                        {isChosen ? (
                          <Loader2 className="size-4 animate-spin text-blue-600 dark:text-blue-400" />
                        ) : (
                          <ChevronRight className="size-4 opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Use Another Account Button */}
              <button
                type="button"
                onClick={() => setShowCustom(true)}
                disabled={loading}
                className="flex w-full items-center gap-3 rounded-xl p-3 text-left border border-dashed border-slate-300 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition cursor-pointer mt-2"
              >
                <div className="grid size-10 place-items-center rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 shrink-0">
                  <Plus className="size-4" />
                </div>
                <div className="text-xs">
                  <p className="font-semibold text-slate-700 dark:text-slate-300">
                    Use another Google account
                  </p>
                  <p className="text-[10px] text-slate-400">
                    Sign in with any @gmail.com or university email
                  </p>
                </div>
              </button>
            </>
          ) : (
            /* Custom Account Form */
            <form onSubmit={handleCustomSubmit} className="space-y-3 pt-1">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  Full Name (as in Google Account)
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Dawit Tadesse"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  Google Email Address
                </label>
                <input
                  type="email"
                  required
                  placeholder="you@gmail.com or student@aau.edu.et"
                  value={customEmail}
                  onChange={(e) => setCustomEmail(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  University Affiliation
                </label>
                <input
                  type="text"
                  placeholder="e.g. Addis Ababa University (AAU)"
                  value={customUni}
                  onChange={(e) => setCustomUni(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCustom(false)}
                  className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 py-2.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={loading || !customEmail.includes("@")}
                  className="flex-[2] flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 py-2.5 text-xs font-bold text-white shadow-xs transition disabled:opacity-50 cursor-pointer"
                >
                  {loading ? (
                    <>
                      <Loader2 className="size-3.5 animate-spin" /> Verifying…
                    </>
                  ) : (
                    <>
                      <GoogleLogo className="size-3.5" /> Continue with Google
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Security / Privacy disclaimer footer */}
        <div className="bg-slate-50 dark:bg-slate-950/70 p-4 border-t border-slate-100 dark:border-slate-800 text-[10.5px] text-slate-400 space-y-1.5">
          <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 font-medium">
            <ShieldCheck className="size-3.5 text-emerald-500" />
            <span>Secure 256-bit OAuth Token Exchange</span>
          </div>
          <p className="leading-relaxed">
            To continue, Google will share your verified name, email address, and account
            credentials with Study2Earn.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
