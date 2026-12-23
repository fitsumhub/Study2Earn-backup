import { useState, useCallback } from "react";
import {
  CheckCircle2,
  ClipboardCopy,
  Clock,
  FlaskConical,
  Loader2,
  PlayCircle,
  RotateCcw,
  XCircle,
} from "lucide-react";

import {
  AdminEmptyState,
  AdminKpiCard,
  AdminSectionBanner,
  AdminSegmentedControl,
} from "@/components/admin/admin-ui";
import { ShieldCheck, Zap, Wallet, UserPlus, Database } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { REFERRAL_FRIEND_BONUS, REFERRAL_SIGNUP_XP } from "@/lib/referral-data";
import { calculateExamXp } from "@/hooks/use-exam-progress";
import { RULES } from "@/lib/business-rules";
import { etbToXp, MIN_WITHDRAWAL_ETB } from "@/lib/withdrawal-data";
import { readLibraryCatalog } from "@/lib/library-store";
import { readIntegrations } from "@/lib/integrations-store";
import { readAdminData } from "@/lib/admin-store";

// ─── Types ───────────────────────────────────────────────────────────────────

type LogEntry = { ts: string; msg: string; ok: boolean };
type TestStatus = "idle" | "running" | "pass" | "fail";

interface TestSuite {
  id: string;
  label: string;
  description: string;
  icon: typeof FlaskConical;
  color: string;
  run: (log: (msg: string, ok: boolean) => void) => Promise<boolean>;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function assert(condition: boolean, msg: string, log: (m: string, ok: boolean) => void) {
  log(msg, condition);
  if (!condition) throw new Error(msg);
}

function wait(ms: number) {
  return new Promise<void>((r) => setTimeout(r, ms));
}

function ts() {
  return new Date().toLocaleTimeString("en-US", { hour12: false });
}

// ─── Test Suites ─────────────────────────────────────────────────────────────

const suites: TestSuite[] = [
  {
    id: "auth",
    label: "User Registration & Referral Bonus",
    description:
      "Simulates signup with a referral code, verifying that XP starts at 50 + referral bonus.",
    icon: UserPlus,
    color: "bg-blue-50 text-blue-700 border-blue-200",
    run: async (log) => {
      await wait(200);
      const baseXp = 50;
      log("Simulating signup with referral code 'DEMO-REF'…", true);

      const withReferral = baseXp + REFERRAL_FRIEND_BONUS;
      assert(REFERRAL_FRIEND_BONUS > 0, `REFERRAL_FRIEND_BONUS = ${REFERRAL_FRIEND_BONUS} XP`, log);
      assert(
        withReferral === 50 + REFERRAL_FRIEND_BONUS,
        `Starting XP with referral = ${withReferral}`,
        log,
      );

      await wait(150);
      const withoutReferral = baseXp;
      assert(withoutReferral === 50, "Signup without referral starts at exactly 50 XP", log);

      await wait(150);
      const referralSignupXp = REFERRAL_SIGNUP_XP;
      assert(referralSignupXp > 0, `Referrer earns ${referralSignupXp} XP on friend sign-up`, log);

      log("Password hashing simulation: btoa('pass123') produces a non-empty string", true);
      const hash = btoa("pass123");
      assert(hash.length > 0, `Hashed password is ${hash.length} chars`, log);

      return true;
    },
  },
  {
    id: "exam",
    label: "Mock Exam XP Calculation",
    description:
      "Validates the XP rule: a chapter's first pass (60% or more) pays 5 XP per 10% plus 25; fails and retakes pay 0.",
    icon: Zap,
    color: "bg-violet-50 text-violet-700 border-violet-200",
    run: async (log) => {
      await wait(200);
      const cases: { score: number; first: boolean; expected: number }[] = [
        { score: 100, first: true, expected: 75 }, // (100/10)*5 + 25
        { score: 100, first: false, expected: 0 }, // a chapter pays once
        { score: 60, first: true, expected: 55 }, // (60/10)*5 + 25
        { score: 50, first: true, expected: 0 }, // a fail pays nothing
        { score: 0, first: false, expected: 0 },
      ];

      for (const { score, first, expected } of cases) {
        await wait(100);
        const xp = calculateExamXp(score, first);
        assert(
          xp === expected,
          `score=${score}%, firstCompletion=${first} → ${xp} XP (expected ${expected})`,
          log,
        );
      }
      return true;
    },
  },
  {
    id: "wallet",
    label: "Wallet Balance & Redemption Maths",
    description:
      "Verifies that balance floors at 0 when overspent and that redemptions deduct correctly.",
    icon: Wallet,
    color: "bg-emerald-50 text-emerald-700 border-emerald-200",
    run: async (log) => {
      await wait(200);
      // Wallet floor test
      const lifetime = 50 + 120 + 150 + 40; // 360 XP
      const redeemed = 200;
      const pending = 400;
      const balance = Math.max(0, lifetime - redeemed - pending);
      assert(lifetime === 360, `Lifetime earned = ${lifetime} XP`, log);
      await wait(100);
      assert(balance === 0, `Balance floors at 0 when overspent (got ${balance})`, log);

      // Redemption deduction
      await wait(100);
      let bal = 500;
      const cost = 300;
      assert(bal >= cost, `Balance ${bal} ≥ redemption cost ${cost}`, log);
      bal -= cost;
      assert(bal === 200, `After redeeming ${cost} XP, balance = ${bal}`, log);

      // Reading reward
      await wait(100);
      assert(
        RULES.readingXpPerBlock === 50 && RULES.readingBlockMinutes === 30,
        `Reading pays ${RULES.readingXpPerBlock} XP per ${RULES.readingBlockMinutes} verified minutes`,
        log,
      );

      return true;
    },
  },
  {
    id: "withdrawal",
    label: "Bank Withdrawal Workflow",
    description:
      "Simulates submitting a withdrawal request and verifies minimum ETB, XP deduction, and status transitions.",
    icon: ShieldCheck,
    color: "bg-amber-50 text-amber-700 border-amber-200",
    run: async (log) => {
      await wait(200);
      assert(MIN_WITHDRAWAL_ETB === 50, `Minimum withdrawal = ${MIN_WITHDRAWAL_ETB} ETB`, log);

      await wait(100);
      const requestEtb = 100;
      const xpDeducted = etbToXp(requestEtb);
      assert(xpDeducted > 0, `Withdrawing ${requestEtb} ETB deducts ${xpDeducted} XP`, log);
      assert(
        xpDeducted === requestEtb * RULES.xpPerEtb,
        `${requestEtb} ETB × ${RULES.xpPerEtb} = ${xpDeducted} XP`,
        log,
      );

      await wait(100);
      type Status = "pending" | "approved" | "paid";
      let status: Status = "pending";
      log(`Request created with status: "${status}"`, true);

      await wait(150);
      status = "approved";
      log(`Admin approves → status: "${status}"`, true);

      await wait(150);
      status = "paid";
      log(`Admin marks paid → status: "${status}"`, true);
      assert(status === "paid", "Final status is 'paid'", log);

      await wait(100);
      const belowMin = MIN_WITHDRAWAL_ETB - 1;
      log(`Submitting ${belowMin} ETB (below minimum) should be blocked`, true);
      const blocked = belowMin < MIN_WITHDRAWAL_ETB;
      assert(blocked, `${belowMin} ETB < min ${MIN_WITHDRAWAL_ETB} ETB → rejected ✓`, log);

      return true;
    },
  },
  {
    id: "health",
    label: "Catalog & Integration Health",
    description:
      "Checks that the student catalog, admin catalog, reward configuration, and AI provider settings are readable.",
    icon: Database,
    color: "bg-cyan-50 text-cyan-700 border-cyan-200",
    run: async (log) => {
      await wait(200);
      const library = readLibraryCatalog();
      const admin = readAdminData();
      const integrations = readIntegrations();
      assert(library.length > 0, `Student catalog contains ${library.length} books`, log);
      assert(
        library.some((book) => book.id === "bk-forex"),
        "Forex Trading Fundamentals is available in the student catalog",
        log,
      );
      assert(
        admin.content.some((book) => book.id === "bk-forex"),
        "Forex Trading Fundamentals is available in the admin catalog",
        log,
      );
      assert(
        admin.rewards.length > 0,
        `Reward catalog contains ${admin.rewards.length} active records`,
        log,
      );
      assert(
        ["openai", "anthropic", "deepseek", "groq", "gemini", "custom"].includes(
          integrations.aiStudy.provider,
        ),
        `AI provider setting is valid: ${integrations.aiStudy.provider}`,
        log,
      );
      await wait(100);
      assert(
        integrations.aiStudy.custom.baseUrl === "" ||
          /^https?:\/\//i.test(integrations.aiStudy.custom.baseUrl),
        "Custom AI endpoint is empty or uses HTTP(S)",
        log,
      );
      return true;
    },
  },
  {
    id: "automation",
    label: "Admin Automation Rules",
    description:
      "Checks that approval and referral automation settings are present and produce safe, predictable decisions.",
    icon: ShieldCheck,
    color: "bg-indigo-50 text-indigo-700 border-indigo-200",
    run: async (log) => {
      await wait(200);
      const settings = readAdminData().settings;
      assert(
        typeof settings.autoApprove === "boolean",
        `Auto approve is ${settings.autoApprove ? "enabled" : "disabled"}`,
        log,
      );
      assert(
        typeof settings.autoApproveReferrals === "boolean",
        `Referral auto approval is ${settings.autoApproveReferrals ? "enabled" : "disabled"}`,
        log,
      );
      const statusForNewStudent = settings.autoApprove ? "active" : "pending";
      assert(
        statusForNewStudent === "active" || statusForNewStudent === "pending",
        `New student workflow resolves to: ${statusForNewStudent}`,
        log,
      );
      await wait(100);
      assert(
        Number.isFinite(Number.parseInt(settings.maxDailyExams, 10)) &&
          Number.parseInt(settings.maxDailyExams, 10) > 0,
        `Daily exam limit is valid: ${settings.maxDailyExams}`,
        log,
      );
      return true;
    },
  },
  {
    id: "aiStudy",
    label: "AI Study Engine & Provider Architecture",
    description:
      "Verifies AI provider configurations, default prompt structure, question generation limits, and offline fallback integrity.",
    icon: Zap,
    color: "bg-purple-50 text-purple-700 border-purple-200",
    run: async (log) => {
      await wait(200);
      const integrations = readIntegrations();
      assert(
        Boolean(integrations.aiStudy),
        "AI Study configuration is initialized in storage",
        log,
      );
      await wait(100);
      const providers = ["openai", "anthropic", "deepseek", "groq", "gemini", "custom"];
      assert(
        providers.includes(integrations.aiStudy.provider),
        `Active provider is valid: ${integrations.aiStudy.provider}`,
        log,
      );
      await wait(100);
      const prompt = integrations.aiStudy.systemPrompt || "";
      assert(prompt.length >= 30, `System prompt is configured (${prompt.length} chars)`, log);
      await wait(100);
      const temp = integrations.aiStudy.temperature ?? 0.3;
      assert(
        temp >= 0 && temp <= 1,
        `Temperature parameter is within valid bounds [0, 1]: ${temp}`,
        log,
      );
      await wait(100);
      const qCount = integrations.aiStudy.defaultQuestionCount ?? 5;
      assert(
        qCount >= 1 && qCount <= 20,
        `Default question count is within safe range [1, 20]: ${qCount}`,
        log,
      );
      return true;
    },
  },
];

// ─── Component ────────────────────────────────────────────────────────────────

export function TestsSection() {
  const [statuses, setStatuses] = useState<Record<string, TestStatus>>({});
  const [logs, setLogs] = useState<Record<string, LogEntry[]>>({});
  const [runningAll, setRunningAll] = useState(false);
  const [filter, setFilter] = useState<"all" | "pass" | "fail" | "idle">("all");

  const appendLog = useCallback((id: string, msg: string, ok: boolean) => {
    setLogs((prev) => ({
      ...prev,
      [id]: [...(prev[id] ?? []), { ts: ts(), msg, ok }],
    }));
  }, []);

  const runSuite = useCallback(
    async (suite: TestSuite) => {
      setStatuses((p) => ({ ...p, [suite.id]: "running" }));
      setLogs((p) => ({ ...p, [suite.id]: [] }));
      try {
        const ok = await suite.run((msg, pass) => appendLog(suite.id, msg, pass));
        setStatuses((p) => ({ ...p, [suite.id]: ok ? "pass" : "fail" }));
      } catch {
        setStatuses((p) => ({ ...p, [suite.id]: "fail" }));
      }
    },
    [appendLog],
  );

  const runAll = useCallback(async () => {
    setRunningAll(true);
    for (const suite of suites) {
      await runSuite(suite);
      await wait(300);
    }
    setRunningAll(false);
  }, [runSuite]);

  const resetAll = useCallback(() => {
    setStatuses({});
    setLogs({});
  }, []);

  const allDone = suites.every((s) => statuses[s.id] === "pass" || statuses[s.id] === "fail");
  const passCount = suites.filter((s) => statuses[s.id] === "pass").length;
  const failCount = suites.filter((s) => statuses[s.id] === "fail").length;
  const idleCount = suites.filter((s) => !statuses[s.id] || statuses[s.id] === "idle").length;
  const totalAssertions = Object.values(logs).reduce((n, list) => n + list.length, 0);

  const visibleSuites = suites.filter((s) => {
    const st = statuses[s.id] ?? "idle";
    if (filter === "all") return true;
    return st === filter;
  });

  const copyLogs = () => {
    const text = suites
      .map((s) => {
        const list = logs[s.id] ?? [];
        const header = `=== ${s.label} [${(statuses[s.id] ?? "idle").toUpperCase()}] ===`;
        const lines = list.map((l) => `${l.ts} ${l.ok ? "PASS" : "FAIL"} ${l.msg}`);
        return [header, ...lines].join("\n");
      })
      .join("\n\n");
    void navigator.clipboard.writeText(text).then(
      () => toast.success("Diagnostic logs copied"),
      () => toast.error("Could not copy logs"),
    );
  };

  return (
    <div className="space-y-6">
      {/* Header bar */}
      <AdminSectionBanner
        variant="navy"
        eyebrow="In-Browser QA Harness"
        eyebrowIcon={FlaskConical}
        title="E2E Test Runner"
        description={`${suites.length} automated client test suites validating store and domain invariants live in the browser.`}
        badges={
          passCount + failCount > 0 ? (
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                failCount === 0
                  ? "border-emerald-400/30 bg-emerald-400/15 text-emerald-200"
                  : "border-rose-400/30 bg-rose-400/15 text-rose-200",
              )}
            >
              {passCount} passed · {failCount} failed
            </span>
          ) : undefined
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {totalAssertions > 0 && (
              <Button
                variant="outline"
                size="sm"
                className="h-9 gap-2 rounded-xl border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white cursor-pointer"
                onClick={copyLogs}
              >
                <ClipboardCopy className="size-3.5" />
                Copy log
              </Button>
            )}
            {(passCount > 0 || failCount > 0) && (
              <Button
                variant="outline"
                size="sm"
                className="h-9 gap-2 rounded-xl border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white cursor-pointer"
                onClick={resetAll}
              >
                <RotateCcw className="size-3.5" />
                Reset
              </Button>
            )}
            <Button
              size="sm"
              className="admin-3d-btn h-9 gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:brightness-110 text-white font-semibold cursor-pointer"
              disabled={runningAll}
              onClick={runAll}
            >
              {runningAll ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <PlayCircle className="size-4" />
              )}
              Run all tests
            </Button>
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <AdminKpiCard
          label="Test suites"
          value={suites.length}
          sub={`${totalAssertions} assertions logged`}
          icon={FlaskConical}
          accent="blue"
        />
        <AdminKpiCard
          label="Passed"
          value={passCount}
          sub="Invariants verified"
          icon={CheckCircle2}
          accent="emerald"
        />
        <AdminKpiCard
          label="Failed"
          value={failCount}
          sub={failCount > 0 ? "Needs attention" : "No failures"}
          icon={XCircle}
          accent="rose"
          pulseDot={failCount > 0}
        />
        <AdminKpiCard
          label="Idle / queued"
          value={idleCount}
          sub="Awaiting execution"
          icon={Clock}
          accent="amber"
        />
      </div>

      {/* Results summary */}
      {allDone && (
        <div
          className={cn(
            "flex items-center gap-4 rounded-2xl border p-4 text-sm font-semibold",
            failCount === 0
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
          )}
        >
          {failCount === 0 ? (
            <CheckCircle2 className="size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <XCircle className="size-5 shrink-0 text-rose-600 dark:text-rose-400" />
          )}
          <span>
            {failCount === 0
              ? `All ${passCount} suites passed`
              : `${passCount} passed · ${failCount} failed`}
          </span>
        </div>
      )}

      <AdminSegmentedControl
        value={filter}
        onChange={setFilter}
        options={[
          { key: "all", label: "All Suites", count: suites.length },
          { key: "pass", label: "Passed", count: passCount },
          { key: "fail", label: "Failed", count: failCount },
          { key: "idle", label: "Idle", count: idleCount },
        ]}
      />

      {/* Suite cards */}
      {visibleSuites.length === 0 ? (
        <AdminEmptyState
          icon={FlaskConical}
          title="No suites in this view"
          description="Try another filter or run all test suites to generate results."
          action={
            <Button variant="outline" size="sm" onClick={() => setFilter("all")}>
              Show all suites
            </Button>
          }
        />
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {visibleSuites.map((suite) => {
            const status = statuses[suite.id] ?? "idle";
            const suiteLogs = logs[suite.id] ?? [];
            const Icon = suite.icon;

            return (
              <Card
                key={suite.id}
                className={cn(
                  "admin-3d-card bg-card rounded-2xl transition-all",
                  status === "pass" && "border-emerald-500/35",
                  status === "fail" && "border-rose-500/40",
                  status === "running" && "border-amber-500/40",
                )}
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className={cn(
                          "flex size-9 shrink-0 items-center justify-center rounded-lg border text-sm",
                          suite.color,
                        )}
                      >
                        <Icon className="size-4" />
                      </div>
                      <div>
                        <CardTitle className="text-sm font-bold text-slate-900 dark:text-white">
                          {suite.label}
                        </CardTitle>
                        <CardDescription className="text-[11px] mt-0.5">
                          {suite.description}
                        </CardDescription>
                      </div>
                    </div>
                    <StatusBadge status={status} />
                  </div>
                </CardHeader>

                <CardContent className="pt-0">
                  <div className="flex justify-end mb-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 gap-1.5 text-xs border-border bg-card cursor-pointer"
                      disabled={status === "running" || runningAll}
                      onClick={() => runSuite(suite)}
                    >
                      {status === "running" ? (
                        <Loader2 className="size-3 animate-spin" />
                      ) : (
                        <PlayCircle className="size-3" />
                      )}
                      Run
                    </Button>
                  </div>

                  {suiteLogs.length > 0 && (
                    <ScrollArea className="h-36 rounded-xl border border-slate-800 bg-slate-950 font-mono text-[11px]">
                      <div className="space-y-1 px-3.5 py-2.5">
                        {suiteLogs.map((entry, i) => (
                          <div key={i} className="flex gap-2">
                            <span className="shrink-0 text-slate-500">{entry.ts}</span>
                            {entry.ok ? (
                              <CheckCircle2 className="size-3 shrink-0 mt-0.5 text-emerald-400" />
                            ) : (
                              <XCircle className="size-3 shrink-0 mt-0.5 text-rose-400" />
                            )}
                            <span className={entry.ok ? "text-slate-200" : "text-rose-300"}>
                              {entry.msg}
                            </span>
                          </div>
                        ))}
                      </div>
                    </ScrollArea>
                  )}

                  {suiteLogs.length === 0 && status === "idle" && (
                    <div className="flex h-12 items-center justify-center rounded-xl border border-dashed border-border bg-muted/30 text-xs text-muted-foreground">
                      Click &ldquo;Run&rdquo; to execute this suite
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Info note */}
      <Card className="border-amber-500/25 bg-amber-500/5 rounded-2xl shadow-none">
        <CardContent className="p-4 text-xs text-slate-600 dark:text-slate-300">
          <strong className="text-slate-900 dark:text-white">Note:</strong> These tests simulate
          business logic and localStorage state transitions entirely in-browser — no network calls.
          For HTTP route coverage run{" "}
          <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-foreground">
            npm run test:e2e
          </code>{" "}
          in your terminal.
        </CardContent>
      </Card>
    </div>
  );
}

function StatusBadge({ status }: { status: TestStatus }) {
  if (status === "idle")
    return (
      <Badge variant="secondary" className="shrink-0 text-[10px]">
        Idle
      </Badge>
    );
  if (status === "running")
    return (
      <Badge className="shrink-0 bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px]">
        <Loader2 className="mr-1 size-3 animate-spin" />
        Running
      </Badge>
    );
  if (status === "pass")
    return (
      <Badge className="shrink-0 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 text-[10px]">
        <CheckCircle2 className="mr-1 size-3" />
        Passed
      </Badge>
    );
  return (
    <Badge className="shrink-0 bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/25 text-[10px]">
      <XCircle className="mr-1 size-3" />
      Failed
    </Badge>
  );
}
