import { Check, Circle } from "lucide-react";

import { LIMITS } from "@/lib/platform/constants";
import { cn } from "@/lib/utils";

export type PasswordScore = {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  barClass: string;
  textClass: string;
  checks: {
    length: boolean;
    caseMix: boolean;
    number: boolean;
    symbol: boolean;
  };
};

export function evaluatePasswordStrength(pw: string): PasswordScore {
  const checks = {
    length: pw.length >= LIMITS.passwordMin,
    caseMix: /[a-z]/.test(pw) && /[A-Z]/.test(pw),
    number: /\d/.test(pw),
    symbol: /[^A-Za-z0-9]/.test(pw),
  };
  let passed = Number(checks.length) + Number(checks.caseMix) + Number(checks.number) + Number(checks.symbol);
  if (pw.length >= 12 && passed >= 3) passed = 4;
  if (!pw) {
    return { score: 0, label: "", barClass: "bg-slate-200 dark:bg-slate-700", textClass: "text-slate-400", checks };
  }
  if (!checks.length || passed <= 1) {
    return { score: 1, label: "Weak", barClass: "bg-rose-500", textClass: "text-rose-600 dark:text-rose-400", checks };
  }
  if (passed === 2) {
    return { score: 2, label: "Fair", barClass: "bg-amber-500", textClass: "text-amber-600 dark:text-amber-400", checks };
  }
  if (passed === 3) {
    return { score: 3, label: "Good", barClass: "bg-sky-500", textClass: "text-sky-600 dark:text-sky-400", checks };
  }
  return { score: 4, label: "Strong", barClass: "bg-emerald-500", textClass: "text-emerald-600 dark:text-emerald-400", checks };
}

/** 4-bar strength gauge + requirements checklist for password reset / creation forms. */
export function PasswordStrength({ password }: { password: string }) {
  const info = evaluatePasswordStrength(password);
  const items = [
    { ok: info.checks.length, text: `${LIMITS.passwordMin}+ characters` },
    { ok: info.checks.caseMix, text: "Upper & lowercase" },
    { ok: info.checks.number, text: "A number (0–9)" },
    { ok: info.checks.symbol, text: "A symbol (!@#…)" },
  ];

  return (
    <div className="space-y-2 pt-1" aria-live="polite">
      <div className="flex items-center gap-2">
        <div className="grid flex-1 grid-cols-4 gap-1">
          {[1, 2, 3, 4].map((step) => (
            <span
              key={step}
              className={cn(
                "h-1.5 rounded-full transition-colors",
                password && info.score >= step ? info.barClass : "bg-slate-200 dark:bg-slate-800",
              )}
            />
          ))}
        </div>
        {info.label && (
          <span className={cn("w-12 text-right text-[11px] font-bold", info.textClass)}>
            {info.label}
          </span>
        )}
      </div>

      <ul className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
        {items.map((item) => (
          <li
            key={item.text}
            className={cn(
              "flex items-center gap-1.5 transition-colors",
              item.ok
                ? "font-medium text-emerald-700 dark:text-emerald-400"
                : "text-slate-500 dark:text-slate-400",
            )}
          >
            {item.ok ? (
              <Check className="size-3 shrink-0" />
            ) : (
              <Circle className="size-2.5 shrink-0 opacity-50" />
            )}
            <span>{item.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
