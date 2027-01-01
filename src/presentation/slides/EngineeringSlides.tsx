import {
  ArrowRight,
  Cpu,
  Database,
  FileSearch,
  KeyRound,
  Lock,
  Server,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
} from "lucide-react";

import { SlideHeader, SlideShell, StatusBadge } from "@/components/presentation/SlidePrimitives";
import {
  AI_PROVIDER_LIST,
  DATABASE_ENTITIES,
  TECH_STACK_LAYERS,
} from "@/presentation/data/presentationContent";
import type { SlideMeta } from "@/presentation/data/slides";

/* ── Slide 15 — Technology Stack ──────────────────────────────────────────── */
export function TechnologySlide({ meta }: { meta: SlideMeta }) {
  return (
    <SlideShell meta={meta}>
      <SlideHeader
        meta={meta}
        eyebrow="Technology Stack"
        title="Verified Full-Stack TypeScript Architecture"
        subtitle="Every framework and version below is confirmed directly from package.json and vite.config.ts."
      />

      <div className="grid min-h-0 flex-1 grid-cols-4 gap-4">
        {TECH_STACK_LAYERS.map((layer) => (
          <div
            key={layer.title}
            className="flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#111827]/90"
          >
            <div
              className="border-b border-white/10 px-4 py-3 text-sm font-extrabold text-white"
              style={{ borderTop: `3px solid ${layer.accent}` }}
            >
              {layer.title}
            </div>
            <div className="flex flex-1 flex-col justify-between gap-2 p-3.5">
              {layer.items.map((item) => (
                <div
                  key={item.name}
                  className="rounded-xl border border-white/5 bg-white/[0.03] px-3 py-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-bold text-white">{item.name}</span>
                    <span
                      className="rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold"
                      style={{
                        backgroundColor: `${layer.accent}22`,
                        color: layer.accent === "#155EEF" ? "#60A5FA" : layer.accent,
                      }}
                    >
                      {item.version}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#94A3B8]">{item.note}</div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-3 flex items-center justify-between text-[11px] text-[#94A3B8]">
        <span>Zero paid software license dependencies · All core frameworks open-source</span>
        <span>
          CI &amp; Verification: 97 automated{" "}
          <code className="font-mono text-slate-300">test-*.mjs</code> scripts in repo
        </span>
      </div>
    </SlideShell>
  );
}

/* ── Slide 16 — System Architecture ───────────────────────────────────────── */
export function ArchitectureSlide({ meta }: { meta: SlideMeta }) {
  const layers = [
    {
      label: "1 · Client Layer",
      sub: "Browser / Installable PWA",
      color: "border-blue-300 bg-blue-50/80",
      tag: "bg-[#155EEF] text-white",
      nodes: [
        { title: "React 19 + TanStack Router", desc: "Lazy study modes, EN/አማ UI, 34 themes" },
        { title: "Client Extractors & OCR", desc: "pdf.js, PPTX/DOCX/EPUB, Tesseract.js" },
        { title: "Service Worker (PWA)", desc: "Mobile installable, light/dark modes" },
      ],
    },
    {
      label: "2 · Application Layer",
      sub: "Vercel fra1 (Frankfurt) · maxDuration: 300s",
      color: "border-sky-300 bg-sky-50/80",
      tag: "bg-sky-700 text-white",
      nodes: [
        { title: "SSR & Typed Server Fns", desc: "Zod-validated RPC in src/lib/api/" },
        { title: "Auth, Sessions & RBAC", desc: "HttpOnly cookies · 21 permissions" },
        { title: "Domain Services & Cron", desc: "Exams, XP, payouts, /api/cron/ai-study-jobs" },
      ],
    },
    {
      label: "3 · Data & Storage",
      sub: "Private, Server-Only Access",
      color: "border-orange-300 bg-orange-50/80",
      tag: "bg-[#FF8A00] text-white",
      nodes: [
        { title: "Supabase PostgreSQL 17", desc: "70 tables · RLS · PGlite local dev" },
        { title: "Supabase Auth", desc: "Accounts, password verification bridge" },
        { title: "Cloudflare R2 (S3 API)", desc: "Private bucket · signed uploads" },
      ],
    },
    {
      label: "4 · External Services",
      sub: "HTTPS Integrations",
      color: "border-slate-300 bg-slate-100/90",
      tag: "bg-slate-800 text-white",
      nodes: [
        { title: "AI Providers (Free-first)", desc: "Gemini · Groq · OpenRouter (+ paid opt-in)" },
        { title: "Google OAuth 2.0", desc: "PKCE student sign-in callback" },
        { title: "Resend Email", desc: "Password resets & transactional notices" },
      ],
    },
  ];

  return (
    <SlideShell meta={meta} bgClassName="bg-[#F8FAFC] s2e-deck-grid-light">
      <SlideHeader
        meta={meta}
        eyebrow="System Architecture"
        title="Four-Layer Server-Backed Production Architecture"
        subtitle="Browser never touches PostgreSQL, R2 secrets, or AI provider keys directly."
      />

      <div className="flex min-h-0 flex-1 flex-col justify-between gap-2.5">
        {layers.map((layer, idx) => (
          <div key={layer.label} className="flex flex-1 flex-col justify-center">
            <div
              className={`grid grid-cols-12 items-center gap-3 rounded-2xl border px-4 py-3 ${layer.color}`}
            >
              <div className="col-span-3">
                <span
                  className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-bold ${layer.tag}`}
                >
                  {layer.label}
                </span>
                <div className="mt-1 text-[11px] font-medium text-slate-600">{layer.sub}</div>
              </div>
              <div className="col-span-9 grid grid-cols-3 gap-3">
                {layer.nodes.map((n) => (
                  <div
                    key={n.title}
                    className="rounded-xl border border-slate-200/90 bg-white px-3.5 py-2.5 shadow-xs"
                  >
                    <div className="text-[12.5px] font-bold text-[#080D1D]">{n.title}</div>
                    <div className="mt-0.5 text-[11px] text-slate-600">{n.desc}</div>
                  </div>
                ))}
              </div>
            </div>
            {idx < layers.length - 1 && (
              <div className="flex justify-center py-0.5 text-slate-400">
                <span className="text-xs font-bold leading-none">↕</span>
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-500">
        <span>
          <strong>Staging only:</strong> Cloudflare Workers build exists for staging; production
          deploys to Vercel <code className="font-mono">fra1</code>.
        </span>
        <span className="font-medium text-[#155EEF]">
          Config note: <code className="font-mono">vite.config.ts</code> sets{" "}
          <code className="font-mono">maxDuration: 300s</code> (README cites older 60s).
        </span>
      </div>
    </SlideShell>
  );
}

/* ── Slide 17 — AI Architecture & Workflow ────────────────────────────────── */
export function AIFlowSlide({ meta }: { meta: SlideMeta }) {
  const steps = [
    {
      icon: Upload,
      title: "1. Upload",
      desc: "PDF / PPTX / DOCX / EPUB / scans",
      color: "text-blue-300 bg-[#155EEF]/20",
    },
    {
      icon: FileSearch,
      title: "2. Extract & Clean",
      desc: "pdf.js + Tesseract OCR · strip headers",
      color: "text-sky-300 bg-sky-500/20",
    },
    {
      icon: Cpu,
      title: "3. Chunk & Route",
      desc: "14 prompt templates · free-first router",
      color: "text-[#FF8A00] bg-[#FF8A00]/20",
    },
    {
      icon: ShieldCheck,
      title: "4. validateBatch",
      desc: "Catch cut-offs, leaks & circular defs",
      color: "text-emerald-300 bg-emerald-500/20",
    },
    {
      icon: Sparkles,
      title: "5. Study & Queue",
      desc: "Save verified sets · retry failed jobs",
      color: "text-violet-300 bg-violet-500/20",
    },
  ];

  return (
    <SlideShell meta={meta}>
      <SlideHeader
        meta={meta}
        eyebrow="AI Architecture & Failover"
        title="Resilient Free-First Multi-Provider AI Pipeline"
        subtitle="Built to stay reliable under free-tier quotas, timeouts, and large scanned university PDFs."
      />

      {/* 5-step horizontal pipeline */}
      <div className="mb-5 grid grid-cols-5 gap-3">
        {steps.map((s, i) => (
          <div
            key={s.title}
            className="relative flex flex-col rounded-2xl border border-white/10 bg-[#111827]/90 p-4"
          >
            <div className="mb-2.5 flex items-center justify-between">
              <div
                className={`inline-flex size-9 items-center justify-center rounded-xl ${s.color}`}
              >
                <s.icon className="size-4.5" />
              </div>
              {i < steps.length - 1 && <ArrowRight className="size-4 text-white/25" />}
            </div>
            <div className="text-[13.5px] font-bold text-white">{s.title}</div>
            <div className="mt-1 text-[11.5px] leading-snug text-[#94A3B8]">{s.desc}</div>
          </div>
        ))}
      </div>

      {/* Bottom failover chain + queue box */}
      <div className="grid min-h-0 flex-1 grid-cols-12 gap-4">
        <div className="col-span-7 flex flex-col rounded-2xl border border-white/10 bg-[#111827]/90 p-4">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-white">
              7 Registered AI Providers (src/lib/ai-providers.ts)
            </span>
            <span className="rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
              AI_FREE_ONLY = true default
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {AI_PROVIDER_LIST.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2"
              >
                <div className="min-w-0 pr-2">
                  <div className="truncate text-[12.5px] font-bold text-white">{p.label}</div>
                  <div className="truncate font-mono text-[10px] text-[#94A3B8]">
                    {p.defaultModel}
                  </div>
                </div>
                <span
                  className={
                    p.freeByDefault
                      ? "shrink-0 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300"
                      : "shrink-0 rounded bg-slate-600/40 px-1.5 py-0.5 text-[9px] font-bold text-slate-300"
                  }
                >
                  {p.freeByDefault ? "FREE" : "PAID"}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="col-span-5 flex flex-col justify-between gap-3">
          <div className="rounded-2xl border border-[#155EEF]/35 bg-[#155EEF]/12 p-4">
            <div className="text-xs font-bold uppercase tracking-wider text-[#4D8EFF]">
              Postgres Retry Queue (ai_study_jobs)
            </div>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-blue-100/90">
              Atomic <code className="font-mono text-white">FOR UPDATE SKIP LOCKED</code> claims
              prevent double-processing. Failed jobs retry up to <strong>5 times</strong> with
              backoff:
            </p>
            <div className="mt-2.5 flex items-center gap-1.5 font-mono text-[11px] font-bold text-[#FF8A00]">
              {["2m", "5m", "15m", "30m", "60m"].map((b, i) => (
                <span key={b} className="rounded bg-[#080D1D]/70 px-2 py-1">
                  {i > 0 ? "→ " : ""}
                  {b}
                </span>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-amber-400/30 bg-amber-500/10 p-4 text-[11.5px] leading-snug text-amber-100">
            <strong className="text-[#FF8A00]">Operational Caveat:</strong>{" "}
            <code className="font-mono">vercel.json</code> schedules a daily safety cron (
            <code className="font-mono">0 3 * * *</code>). Rapid 5-minute retries require an
            external cron caller sending{" "}
            <code className="font-mono">Authorization: Bearer CRON_SECRET</code>.
          </div>
        </div>
      </div>
    </SlideShell>
  );
}

/* ── Slide 18 — Database & Infrastructure ─────────────────────────────────── */
export function InfrastructureSlide({ meta }: { meta: SlideMeta }) {
  return (
    <SlideShell meta={meta} bgClassName="bg-[#FFFFFF] s2e-deck-grid-light">
      <SlideHeader
        meta={meta}
        eyebrow="Database & Infrastructure"
        title="Relational Postgres Schema Built for Integrity & Auditability"
        subtitle="Simplified domain map highlighting 24 representative tables out of 70 CREATE TABLE definitions in migrations."
      />

      {/* Top verified stats */}
      <div className="mb-4 grid grid-cols-4 gap-3">
        {[
          {
            val: "70",
            label: "SQL Tables in Code",
            sub: "33 migration files (001–035)",
            accent: "text-[#155EEF]",
          },
          {
            val: "RLS",
            label: "Row-Level Security",
            sub: "Enabled on Supabase Prod",
            accent: "text-emerald-600",
          },
          {
            val: "R2",
            label: "Cloudflare Storage",
            sub: "Private S3 bucket · signed URLs",
            accent: "text-[#FF8A00]",
          },
          {
            val: "PGlite",
            label: "Embedded Test DB",
            sub: "Same SQL dialect locally",
            accent: "text-slate-800",
          },
        ].map((s) => (
          <div
            key={s.label}
            className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm"
          >
            <div className={`text-2xl font-black s2e-deck-tabular ${s.accent}`}>{s.val}</div>
            <div className="mt-0.5 text-[12.5px] font-bold text-[#080D1D]">{s.label}</div>
            <div className="text-[11px] text-slate-500">{s.sub}</div>
          </div>
        ))}
      </div>

      {/* 4 Entity Groups */}
      <div className="grid min-h-0 flex-1 grid-cols-4 gap-3">
        {DATABASE_ENTITIES.map((g) => (
          <div
            key={g.group}
            className="flex flex-col rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4"
          >
            <div className="mb-3 flex items-center gap-2">
              <Database className="size-4" style={{ color: g.color }} />
              <span className="text-[12px] font-extrabold text-[#080D1D]">{g.group}</span>
            </div>
            <div className="flex flex-1 flex-col gap-1.5">
              {g.tables.map((t) => (
                <div
                  key={t}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-[11px] font-semibold text-slate-700"
                >
                  {t}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Immutable Ledger + Transparent Discrepancy Callout */}
      <div className="mt-3 grid grid-cols-12 gap-3">
        <div className="col-span-6 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-[11.5px] text-blue-950">
          <strong>Ledger Design:</strong> Balances are <em>never</em> overwritten columns —{" "}
          <code className="font-mono">SUM(amount)</code> over{" "}
          <code className="font-mono">xp_ledger</code> with{" "}
          <code className="font-mono">UNIQUE(user_id, reason, reference_id)</code>.
        </div>
        <div className="col-span-6 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-[11.5px] text-amber-950">
          <strong>Doc Discrepancy:</strong> Current migrations define{" "}
          <strong>70 tables / 33 files</strong>; Jan 2027 report cites 77 tables; README cites older
          66 / 26 snapshot.
        </div>
      </div>
    </SlideShell>
  );
}

/* ── Slide 19 — Security & Reliability ────────────────────────────────────── */
export function SecuritySlide({ meta }: { meta: SlideMeta }) {
  const pillars = [
    {
      icon: Lock,
      title: "Server-First RBAC",
      desc: "Every mutation re-verifies session & permission on the server (21 permissions, 8 roles). Hidden UI menus never protect data.",
      tag: "Server-Enforced",
    },
    {
      icon: KeyRound,
      title: "Sessions & OAuth",
      desc: "HttpOnly signed cookies, Google OAuth 2.0 + PKCE, password hashing, and brute-force login/rate limit tables.",
      tag: "Server-Enforced",
    },
    {
      icon: Shield,
      title: "Encrypted AI Key Vault",
      desc: "Admin-entered provider keys encrypted with AES-256-GCM (AI_KEYS_SECRET) in Postgres; masked on read and locked if secret missing.",
      tag: "Server-Enforced",
    },
    {
      icon: Server,
      title: "Money & Withdrawal Safety",
      desc: "Atomic XP deduction, withdrawal idempotency keys, monthly budget cap, single refund, and staff cannot approve own requests.",
      tag: "Server-Enforced",
    },
    {
      icon: ShieldCheck,
      title: "Leak & Upload Protection",
      desc: "Answer keys & cloze tokens redacted pre-submission. Uploads check real magic bytes. CRON_SECRET uses constant-time comparison.",
      tag: "Server-Enforced",
    },
    {
      icon: ShieldAlert,
      title: "Anti-Cheat Shields (12 → 22)",
      desc: "Admin exposes 22 shields in 6 groups. Server timers & caps enforce; browser tab-switch/DevTools traps are deterrents only.",
      tag: "Hybrid Control",
    },
  ];

  return (
    <SlideShell meta={meta}>
      <SlideHeader
        meta={meta}
        eyebrow="Security & Reliability"
        title="Defense in Depth Without Overstating Guarantees"
        subtitle="Verified controls across auth, data, payouts, AI keys, and uploads — clearly separating browser deterrents."
      />

      <div className="grid min-h-0 flex-1 grid-cols-3 gap-4">
        {pillars.map((p) => (
          <div
            key={p.title}
            className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#111827]/90 p-5"
          >
            <div>
              <div className="mb-3 flex items-center justify-between">
                <div className="inline-flex size-10 items-center justify-center rounded-xl bg-[#155EEF]/20 text-[#4D8EFF]">
                  <p.icon className="size-5" />
                </div>
                <StatusBadge
                  status={p.tag === "Server-Enforced" ? "LIVE" : "PARTIAL"}
                  theme="dark"
                  label={p.tag}
                  className="text-[9.5px]"
                />
              </div>
              <h3 className="text-[16px] font-bold text-white">{p.title}</h3>
              <p className="mt-2 text-[12.5px] leading-relaxed text-[#94A3B8]">{p.desc}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-3 flex items-center justify-between rounded-xl border border-white/10 bg-[#111827]/80 px-4 py-2.5 text-[11.5px] text-slate-300">
        <span>
          <strong>Automated Audit:</strong> Report records{" "}
          <strong className="text-emerald-400">39/42</strong> suites passing (all accounts, exams,
          money &amp; AI suites passed).
        </span>
        <span className="text-[#FF8A00]">
          Unmerged security hardening branch &amp; formal legal review remain pending.
        </span>
      </div>
    </SlideShell>
  );
}
