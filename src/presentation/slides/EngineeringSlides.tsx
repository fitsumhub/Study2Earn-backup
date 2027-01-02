import {
  ArrowDown,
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
import { Scene3D } from "@/components/presentation/Scene3D";
import { SchemaDiagram } from "@/components/presentation/SchemaDiagram";
import {
  CountText,
  CountUp,
  revealProps,
  useDeckMotion,
} from "@/components/presentation/deck-motion";
import {
  AI_PROVIDER_LIST,
  DATABASE_ENTITIES,
  TECH_STACK_LAYERS,
} from "@/presentation/data/presentationContent";
import { SCHEMA_DIAGRAMS } from "@/presentation/data/schemaDiagrams";
import type { SlideMeta } from "@/presentation/data/slides";
import { cn } from "@/lib/utils";

/* ── Slide 24 — Technology Stack & Coding Standards (§4.1–4.2) ───────────── */
export function TechnologySlide({ meta }: { meta: SlideMeta }) {
  const deck = useDeckMotion();
  return (
    <SlideShell meta={meta}>
      <SlideHeader
        meta={meta}
        eyebrow="Technology Stack & Coding Standards · §4.1–4.2"
        title="Full-Stack TypeScript Engineering & Quality Governance"
        subtitle="Zero paid license dependencies (MIT / Apache 2.0) paired with strict typing and uniform module conventions."
      />

      <div {...revealProps(deck, 1)} className="s2e-tablet-2 grid min-h-0 flex-1 grid-cols-4 gap-4">
        {TECH_STACK_LAYERS.map((layer) => (
          <div
            key={layer.title}
            className="flex flex-col overflow-hidden rounded-2xl border border-[#ECDCD8] bg-white shadow-sm"
          >
            <div
              className="border-b border-[#ECDCD8] bg-[#FAF4F1] px-4 py-2.5 font-serif text-sm font-bold text-[#261715]"
              style={{ borderTop: `3px solid ${layer.accent}` }}
            >
              {layer.title}
            </div>
            <div className="flex flex-1 flex-col justify-between gap-1.5 p-3">
              {layer.items.map((item) => (
                <div
                  key={item.name}
                  className="rounded-xl border border-[#ECDCD8]/70 bg-[#FCF7F5] px-3 py-2"
                >
                  <div className="flex flex-nowrap items-center justify-between gap-2">
                    <span className="text-[12.5px] font-bold text-[#261715]">{item.name}</span>
                    <span
                      className={cn(
                        "shrink-0 rounded px-1.5 py-0.5 font-mono text-[9.5px] font-bold",
                        layer.accent === "#D4961A" ? "text-[#1C0F0C]" : "text-white",
                      )}
                      style={{ backgroundColor: layer.accent }}
                    >
                      {item.version}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[10.5px] text-[#544542]">{item.note}</div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Coding Standards & Governance Summary Strip (§4.2) */}
      <div
        {...revealProps(deck, 2)}
        className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#CBE1E4] bg-[#EFF7F8] px-4 py-2 text-[11px] text-[#0B4D54]"
      >
        <span>
          <strong>Coding Standards (§4.2):</strong> TypeScript{" "}
          <code className="font-mono">5.8 strict</code> ·{" "}
          <code className="font-mono">camelCase / PascalCase / kebab-case</code> · ESLint + Prettier
          hooks
        </span>
        <span className="font-semibold">
          0 ETB licenses · 97 <code className="font-mono">test-*.mjs</code> scripts · Zero build
          errors
        </span>
      </div>
    </SlideShell>
  );
}

/* ── Slide 23 — System Architecture (Dark Theme) ──────────────────────────── */
export function ArchitectureSlide({ meta }: { meta: SlideMeta }) {
  const deck = useDeckMotion();
  const layers = [
    {
      label: "1 · Client Layer",
      sub: "Browser / Installable PWA",
      accent: "border-l-[#DE7A6A] bg-[#201311]",
      tag: "bg-[#873226] text-white",
      boundary: "HTTPS RPC · Zod 4 validation · HttpOnly session cookies",
      nodes: [
        { title: "React 19 + TanStack Router", desc: "Lazy study modes, EN/አማ UI, 34 themes" },
        { title: "Client Extractors & OCR", desc: "pdf.js, PPTX/DOCX/EPUB, Tesseract.js" },
        { title: "Service Worker (PWA)", desc: "Mobile installable, light/dark modes" },
      ],
    },
    {
      label: "2 · Application Layer",
      sub: "Vercel fra1 (Frankfurt) · 300s max",
      accent: "border-l-[#93C3CA] bg-[#201311]",
      tag: "bg-[#0F6973] text-white",
      boundary: "Service-role SQL + Signed R2 upload URLs (zero direct DB access)",
      nodes: [
        { title: "SSR & Typed Server Fns", desc: "Zod-validated TanStack Start handlers" },
        { title: "Auth, Sessions & RBAC", desc: "HttpOnly cookies · 21 server permissions" },
        { title: "Domain Services & Cron", desc: "Exams, XP ledger, payouts, AI jobs" },
      ],
    },
    {
      label: "3 · Data & Storage",
      sub: "Private, Server-Only Access",
      accent: "border-l-[#DBA01E] bg-[#201311]",
      tag: "bg-[#D4961A] text-[#1C0F0C]",
      boundary: "Outbound HTTPS API integrations",
      nodes: [
        { title: "Supabase PostgreSQL", desc: "70 tables · RLS · PGlite local dev" },
        { title: "Supabase Auth", desc: "Accounts & password verification bridge" },
        { title: "Cloudflare R2 (S3 API)", desc: "Private bucket · signed uploads" },
      ],
    },
    {
      label: "4 · External Services",
      sub: "HTTPS Integrations",
      accent: "border-l-[#CABEBC] bg-[#201311]",
      tag: "bg-[#544542] text-white",
      boundary: null,
      nodes: [
        { title: "AI Providers (Free-first)", desc: "Gemini · Groq · OpenRouter (+ paid opt-in)" },
        { title: "Google OAuth 2.0", desc: "PKCE student sign-in callback" },
        { title: "Resend Email", desc: "Password resets & transactional notices" },
      ],
    },
  ];

  return (
    <SlideShell meta={meta}>
      <SlideHeader
        meta={meta}
        eyebrow="System Architecture & Deployment · Fig. 3.1 & 3.4"
        title="Four-Layer Architecture & Deployment Topology"
        subtitle="Browser clients never touch PostgreSQL credentials, Cloudflare R2 keys, or encrypted AI provider secrets directly."
        rightSlot={
          <Scene3D
            kind="stack"
            label="Decorative 3D stack of four slabs, one per architecture layer"
            className="s2e-header-scene h-[120px] w-[176px]"
          />
        }
      />

      <div className="flex min-h-0 flex-1 flex-col justify-between">
        {layers.map((layer, idx) => (
          <div key={layer.label} {...revealProps(deck, idx + 1)} className="flex flex-col">
            <div
              className={cn(
                "grid grid-cols-12 items-center gap-4 rounded-xl border border-[#FAF0EE]/12 border-l-4 px-4 py-2.5",
                layer.accent,
              )}
            >
              <div className="col-span-3">
                <span
                  className={cn(
                    "inline-block rounded-md px-2 py-0.5 text-[10.5px] font-bold",
                    layer.tag,
                  )}
                >
                  {layer.label}
                </span>
                <div className="mt-1 text-[11px] font-medium text-[#CABEBC]">{layer.sub}</div>
              </div>
              <div className="s2e-stack col-span-9 grid grid-cols-3 divide-x divide-[#FAF0EE]/10 rounded-xl border border-[#FAF0EE]/10 bg-[#170D0C] py-2">
                {layer.nodes.map((n) => (
                  <div key={n.title} className="px-3.5">
                    <div className="text-[12.5px] font-bold text-[#FAF0EE]">{n.title}</div>
                    <div className="mt-0.5 text-[11px] leading-snug text-[#A49896]">{n.desc}</div>
                  </div>
                ))}
              </div>
            </div>

            {layer.boundary && (
              <div className="my-1 flex items-center justify-center gap-2 text-[10px] font-semibold text-[#CABEBC]">
                <ArrowDown className="size-3 text-[#DBA01E]" aria-hidden="true" />
                <span className="rounded-full border border-[#FAF0EE]/15 bg-[#201311] px-2.5 py-0.5">
                  {layer.boundary}
                </span>
                <ArrowDown className="size-3 text-[#DBA01E]" aria-hidden="true" />
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="mt-2.5 flex items-center justify-between border-t border-[#FAF0EE]/10 pt-2 text-[11px] text-[#A49896]">
        <span>
          <strong className="text-[#FAF0EE]">Runtime:</strong> React 19 · TanStack Start ·
          TypeScript 5.8 · Tailwind 4 · Vite 7 · Zod 4
        </span>
        <span className="rounded-full border border-[#93C3CA]/30 bg-[#0F6973]/30 px-2.5 py-0.5 font-semibold text-[#93C3CA]">
          Production Edge: Vercel fra1 (Frankfurt)
        </span>
      </div>
    </SlideShell>
  );
}

/* ── Slide 20 — AI Architecture & Workflow ────────────────────────────────── */
export function AIFlowSlide({ meta }: { meta: SlideMeta }) {
  const deck = useDeckMotion();
  const steps = [
    {
      icon: Upload,
      title: "1. Upload",
      desc: "PDF, PPTX, DOCX, EPUB & scans",
      color: "bg-[#873226] text-white",
    },
    {
      icon: FileSearch,
      title: "2. Extract & Clean",
      desc: "pdf.js + Tesseract OCR noise strip",
      color: "bg-[#0F6973] text-white",
    },
    {
      icon: Cpu,
      title: "3. Chunk & Route",
      desc: "6 prompt templates · free-first",
      color: "bg-[#D4961A] text-[#1C0F0C]",
    },
    {
      icon: ShieldCheck,
      title: "4. validateBatch",
      desc: "Catch cut-offs, leaks & loops",
      color: "bg-emerald-700 text-white",
    },
    {
      icon: Sparkles,
      title: "5. Study & Queue",
      desc: "Save verified sets · retry queue",
      color: "bg-[#873226] text-white",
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

      {/* Connected 5-stage horizontal pipeline rail */}
      <div
        {...revealProps(deck, 1)}
        className="relative mb-4 rounded-2xl border border-[#FAF0EE]/12 bg-[#201311] p-4"
      >
        <div
          data-draw="wipe"
          className="s2e-phone-hidden absolute left-16 right-16 top-8 h-[2px] bg-gradient-to-r from-[#DE7A6A] via-[#DBA01E] to-emerald-400 opacity-45"
          aria-hidden="true"
        />
        <div className="s2e-timeline relative grid grid-cols-5 gap-3 [--dot:36px]">
          {steps.map((s) => (
            <div key={s.title} className="flex flex-col items-center text-center">
              <div
                className={cn(
                  "flex size-9 items-center justify-center rounded-full border-2 border-[#201311] shadow-md",
                  s.color,
                )}
              >
                <s.icon className="size-4" />
              </div>
              <div className="mt-2 text-[12.5px] font-bold text-[#FAF0EE]">{s.title}</div>
              <div className="mt-0.5 text-[11px] leading-snug text-[#A49896]">{s.desc}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Bottom ordered failover registry + queue box */}
      <div className="grid min-h-0 flex-1 grid-cols-12 gap-5">
        <div
          {...revealProps(deck, 2)}
          className="col-span-7 flex flex-col justify-between rounded-2xl border border-[#FAF0EE]/12 bg-[#201311] p-4"
        >
          <div className="mb-2 flex items-center justify-between border-b border-[#FAF0EE]/10 pb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[#FAF0EE]">
              7 Registered AI Providers (Ordered Failover)
            </span>
            <span className="rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
              AI_FREE_ONLY = true default
            </span>
          </div>
          <div className="grid flex-1 grid-cols-2 gap-2">
            {AI_PROVIDER_LIST.map((p, idx) => (
              <div
                key={p.id}
                className={cn(
                  "flex flex-nowrap items-center justify-between rounded-xl border border-[#FAF0EE]/10 bg-[#FAF0EE]/[0.03] px-3 py-2",
                  AI_PROVIDER_LIST.length % 2 === 1 &&
                    idx === AI_PROVIDER_LIST.length - 1 &&
                    "col-span-2",
                )}
              >
                <div className="flex min-w-0 items-center gap-2.5 pr-2">
                  <span className="font-mono text-[10px] font-bold text-[#DBA01E] s2e-deck-tabular">
                    #{idx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-[12.5px] font-bold text-[#FAF0EE]">{p.label}</div>
                    <div className="truncate font-mono text-[10px] text-[#A49896]">
                      {p.defaultModel}
                    </div>
                  </div>
                </div>
                <span
                  className={
                    p.freeByDefault
                      ? "shrink-0 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300"
                      : "shrink-0 rounded bg-[#FAF0EE]/15 px-1.5 py-0.5 text-[9px] font-bold text-[#E4D9D7]"
                  }
                >
                  {p.freeByDefault ? "FREE" : "PAID"}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="col-span-5 flex flex-col justify-between gap-3">
          <div
            {...revealProps(deck, 3)}
            className="flex flex-1 flex-col justify-center rounded-2xl border border-[#DE7A6A]/35 bg-[#873226]/15 p-4"
          >
            <div className="text-xs font-bold uppercase tracking-wider text-[#EEA599]">
              Postgres Retry Queue (ai_study_jobs)
            </div>
            <p className="mt-1.5 text-[12px] leading-relaxed text-[#E4D9D7]">
              Atomic <code className="font-mono text-[#FAF0EE]">FOR UPDATE SKIP LOCKED</code> claims
              prevent duplicate work. Failed jobs retry up to <strong>5 times</strong>:
            </p>
            <div className="mt-2.5 flex items-center justify-between gap-1 rounded-xl border border-[#FAF0EE]/10 bg-[#130B0A]/85 px-3 py-2 font-mono text-[11px] font-bold text-[#DBA01E]">
              {["2m", "5m", "15m", "30m", "60m"].map((b, i) => (
                <div key={b} className="flex items-center gap-1">
                  {i > 0 && <ArrowRight className="size-3 text-[#A49896]" />}
                  <span>{b}</span>
                </div>
              ))}
            </div>
          </div>

          <div
            {...revealProps(deck, 3)}
            className="flex flex-1 flex-col justify-center rounded-2xl border border-[#FAF0EE]/12 bg-[#201311] p-4"
          >
            <div className="text-xs font-bold uppercase tracking-wider text-[#DBA01E]">
              Quality Gate &amp; Cron Caveat
            </div>
            <ul className="mt-1.5 space-y-1.5 text-[11.5px] leading-snug text-[#A49896]">
              <li>
                <strong className="text-[#FAF0EE]">Targeted retry:</strong>{" "}
                <code className="font-mono text-[#E4D9D7]">validateBatch</code> rejects only
                truncated, leaked, or circular items.
              </li>
              <li>
                <strong className="text-[#FAF0EE]">Scheduler note:</strong> Built-in Vercel cron
                runs daily; 5-minute retries rely on an external cron caller.
              </li>
              <li>
                <strong className="text-[#FAF0EE]">Offline guard:</strong> Tutor answers carry a{" "}
                <em>Needs review</em> label if providers are unavailable.
              </li>
            </ul>
          </div>
        </div>
      </div>
    </SlideShell>
  );
}

/* ── Key relationships: foreign keys checked in src/server/db/migrations ─── */
const RELATION_LANE_Y = [0, 40, 80] as const;
const RELATION_BOX_W = 17;
const RELATION_BOX_H = 24;

type RelationNode = { id: string; x: number; lane: 0 | 1 | 2; strong?: boolean };

const RELATION_NODES: RelationNode[] = [
  { id: "departments", x: 0, lane: 0 },
  { id: "courses", x: 22, lane: 0 },
  { id: "exams", x: 44, lane: 0 },
  { id: "exam_submissions", x: 66, lane: 0 },
  { id: "users", x: 0, lane: 1, strong: true },
  { id: "ai_study_sets", x: 22, lane: 1 },
  { id: "ai_study_documents", x: 44, lane: 1 },
  { id: "ai_study_jobs", x: 66, lane: 1 },
  { id: "withdrawals", x: 0, lane: 2 },
  { id: "xp_ledger", x: 22, lane: 2 },
];

const RELATION_EDGES: { from: string; to: string }[] = [
  { from: "departments", to: "courses" },
  { from: "courses", to: "exams" },
  { from: "exams", to: "exam_submissions" },
  { from: "users", to: "ai_study_sets" },
  { from: "ai_study_sets", to: "ai_study_documents" },
  { from: "ai_study_documents", to: "ai_study_jobs" },
  { from: "users", to: "withdrawals" },
  { from: "users", to: "xp_ledger" },
];

function relationEdgePath(from: RelationNode, to: RelationNode): string {
  const scaleX = 11.6;
  const fx = from.x * scaleX;
  const tx = to.x * scaleX;
  const bw = RELATION_BOX_W * scaleX;
  const fromY = RELATION_LANE_Y[from.lane];
  const toY = RELATION_LANE_Y[to.lane];
  const mid = RELATION_BOX_H / 2;
  if (from.lane === to.lane) {
    return `M ${fx + bw} ${fromY + mid} L ${tx - 2} ${toY + mid}`;
  }
  if (from.x === to.x) {
    return `M ${fx + bw / 2} ${fromY + RELATION_BOX_H} L ${tx + bw / 2} ${toY - 2}`;
  }
  const elbowX = fx + bw + (tx - (fx + bw)) / 2;
  return `M ${fx + bw} ${fromY + mid + 4} L ${elbowX} ${fromY + mid + 4} L ${elbowX} ${toY + mid} L ${tx - 2} ${toY + mid}`;
}

function RelationStrip() {
  const nodeById = new Map(RELATION_NODES.map((n) => [n.id, n]));
  return (
    <div className="mt-2.5 rounded-2xl border border-[#ECDCD8] bg-[#F2E7E3] p-3">
      <div className="mb-2 flex items-center justify-between text-[10.5px]">
        <span className="font-extrabold uppercase tracking-wider text-[#261715]">
          Core Foreign-Key Graph (10 of 70 Tables)
        </span>
        <span className="font-medium text-[#544542]">Parent (1) → Child (*)</span>
      </div>
      <ul className="s2e-flow-only space-y-1.5 font-mono text-[12px] font-semibold text-[#261715]">
        {RELATION_EDGES.map((e) => (
          <li key={`${e.from}-${e.to}`}>
            {e.from} → {e.to}
          </li>
        ))}
      </ul>
      <div className="s2e-stage-only relative h-[104px] w-full">
        <svg
          viewBox="0 0 1160 104"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full overflow-visible"
          aria-hidden="true"
        >
          <defs>
            <marker
              id="s2e-fk-arrow"
              markerWidth="7"
              markerHeight="7"
              refX="6"
              refY="3.5"
              orient="auto"
              markerUnits="userSpaceOnUse"
            >
              <path d="M 0 0 L 7 3.5 L 0 7 z" style={{ fill: "var(--line-ink)" }} />
            </marker>
          </defs>
          {RELATION_EDGES.map((e) => {
            const from = nodeById.get(e.from);
            const to = nodeById.get(e.to);
            if (!from || !to) return null;
            return (
              <path
                key={`${e.from}-${e.to}`}
                data-draw=""
                d={relationEdgePath(from, to)}
                fill="none"
                style={{ stroke: "var(--line-ink)" }}
                strokeWidth={1.6}
                markerEnd="url(#s2e-fk-arrow)"
              />
            );
          })}
        </svg>
        {RELATION_NODES.map((n) => (
          <div
            key={n.id}
            style={{
              left: `${n.x}%`,
              top: RELATION_LANE_Y[n.lane],
              width: `${RELATION_BOX_W}%`,
              height: RELATION_BOX_H,
            }}
            className={cn(
              "absolute flex items-center truncate rounded-md border px-2 font-mono text-[12px] font-semibold",
              n.strong
                ? "border-[#9E3B2E] bg-[#873226] text-white"
                : "border-[#ECDCD8] bg-white text-[#261715]",
            )}
          >
            {n.id}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── Slide 26 — Database Schema: an overview, then one diagram per domain ──── */
const DATABASE_VIEWS = ["Overview", ...SCHEMA_DIAGRAMS.map((d) => d.label)];

export function InfrastructureSlide({ meta }: { meta: SlideMeta }) {
  const deck = useDeckMotion();
  const view = Math.min(deck.view, DATABASE_VIEWS.length - 1);
  const diagram = SCHEMA_DIAGRAMS[view - 1];
  return (
    <SlideShell meta={meta}>
      <SlideHeader
        meta={meta}
        eyebrow="Database & Infrastructure"
        title="Relational Postgres Schema for Integrity & Auditability"
        subtitle="Key tables grouped by domain with core foreign keys below (70 tables across 33 migrations)."
      />

      {/* Next steps through these views. The tabs open one directly. */}
      <div
        role="group"
        aria-label="Database views"
        data-views={DATABASE_VIEWS.length}
        data-enter="block"
        className="s2e-schema-tabs rounded-xl border border-[#ECDCD8] bg-[#F2E7E3]"
      >
        {DATABASE_VIEWS.map((label, i) => (
          <button
            key={label}
            type="button"
            aria-pressed={view === i}
            onClick={() => deck.setView(i)}
            className={cn(
              "rounded-lg px-3 py-[3px] text-[12.5px] font-bold transition-colors",
              view === i ? "bg-[#873226] text-white" : "text-[#544542] hover:text-[#261715]",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {diagram ? <SchemaDiagram key={diagram.id} data={diagram} /> : <DatabaseOverview />}
    </SlideShell>
  );
}

function DatabaseOverview() {
  return (
    <>
      {/* Unified 4-column typographic stat ledger */}
      <div className="s2e-stats mb-3.5 grid grid-cols-4 divide-x divide-[#ECDCD8] rounded-2xl border border-[#ECDCD8] bg-white py-2.5 shadow-2xs">
        {[
          {
            val: <CountUp to={70} delay={0.5} />,
            label: "Tables from migrations",
            sub: "33 migrations, numbered 001–035",
            accent: "text-[#9E3B2E]",
          },
          {
            val: "RLS",
            label: "Row-Level Security",
            sub: "Set in migration 010",
            accent: "text-emerald-700",
          },
          {
            val: "R2",
            label: "Cloudflare Storage",
            sub: "Private S3 bucket · signed URLs",
            accent: "text-[#A85D19]",
          },
          {
            val: "PGlite",
            label: "Embedded Test DB",
            sub: "Same SQL dialect locally",
            accent: "text-[#0F6973]",
          },
        ].map((s) => (
          <div key={s.label} className="px-4">
            <div className={`font-serif text-xl font-bold s2e-deck-tabular ${s.accent}`}>
              {s.val}
            </div>
            <div className="mt-0.5 text-[12px] font-bold text-[#261715]">{s.label}</div>
            <div className="text-[10.5px] text-[#544542]">{s.sub}</div>
          </div>
        ))}
      </div>

      {/* 4 Entity Groups */}
      <div className="s2e-tablet-2 grid grid-cols-4 gap-3">
        {DATABASE_ENTITIES.map((g) => (
          <div
            key={g.group}
            className="flex flex-col rounded-2xl border border-[#ECDCD8] bg-[#F2E7E3] p-3"
          >
            <div className="mb-2 flex items-center gap-2 border-b border-[#ECDCD8] pb-1.5">
              <Database className="size-4" style={{ color: g.color }} />
              <span className="text-[12px] font-extrabold text-[#261715]">{g.group}</span>
            </div>
            <div className="flex flex-1 flex-col gap-0.5">
              {g.tables.map((t) => (
                <div
                  key={t}
                  className="rounded-md bg-white/90 px-2.5 py-1 font-mono text-[11px] font-semibold text-[#544542]"
                >
                  {t}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <RelationStrip />

      {/* Immutable ledger note */}
      <div className="mt-2.5 border-l-2 border-[#9E3B2E] bg-[#FEF5F3] px-3.5 py-2 text-[11.5px] text-[#55221B]">
        <strong>Ledger Design:</strong> Balances are <em>never</em> overwritten columns —{" "}
        <code className="font-mono">SUM(amount)</code> over{" "}
        <code className="font-mono">xp_ledger</code> with{" "}
        <code className="font-mono">UNIQUE(user_id, reason, reference_id)</code>.
      </div>
    </>
  );
}

/* ── Slide 22 — Security & Reliability ────────────────────────────────────── */
export function SecuritySlide({ meta }: { meta: SlideMeta }) {
  const deck = useDeckMotion();
  const serverLayers = [
    {
      icon: Lock,
      title: "Server-First RBAC",
      desc: "Every mutation re-verifies session & permission on the server (21 permissions, 8 roles). Hidden menus never protect data.",
    },
    {
      icon: KeyRound,
      title: "Sessions & Google OAuth PKCE",
      desc: "HttpOnly signed cookies, hashed passwords, Google OAuth 2.0 + PKCE, and login rate-limit tables.",
    },
    {
      icon: Shield,
      title: "Encrypted AI Key Vault",
      desc: "Admin provider keys encrypted via AES-256-GCM (AI_KEYS_SECRET) in Postgres; masked on read and locked when unset.",
    },
    {
      icon: Server,
      title: "Atomic Money & Payout Locks",
      desc: "Atomic XP deduction, withdrawal idempotency keys, monthly budget cap, single refund, and self-approval block.",
    },
  ];

  return (
    <SlideShell meta={meta}>
      <SlideHeader
        meta={meta}
        eyebrow="Security & Reliability"
        title="Defense in Depth Without Overstating Guarantees"
        subtitle="Separating strict server-enforced controls from browser deterrents."
      />

      <div className="grid min-h-0 flex-1 grid-cols-12 items-stretch gap-6">
        {/* Left: 4 Server-Enforced Defense Layers */}
        <div
          {...revealProps(deck, 1)}
          className="col-span-7 flex flex-col justify-between rounded-2xl border border-emerald-400/25 bg-[#201311] p-5"
        >
          <div className="mb-2 flex items-center justify-between border-b border-[#FAF0EE]/10 pb-2.5">
            <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-emerald-300">
              Server-Enforced Controls
            </span>
            <StatusBadge status="LIVE" theme="dark" label="Enforced" className="text-[9.5px]" />
          </div>

          <div className="flex flex-1 flex-col justify-between divide-y divide-[#FAF0EE]/10">
            {serverLayers.map((p) => (
              <div key={p.title} className="flex items-start gap-3.5 py-2.5 first:pt-1 last:pb-1">
                <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300">
                  <p.icon className="size-4.5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-serif text-[15.5px] font-bold text-[#FAF0EE]">{p.title}</h3>
                  <p className="mt-0.5 text-[12px] leading-snug text-[#A49896]">{p.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Hybrid Deterrent Boundary & CI Status */}
        <div {...revealProps(deck, 2)} className="col-span-5 flex flex-col justify-between gap-4">
          <div className="flex flex-1 flex-col justify-between rounded-2xl border border-[#DBA01E]/30 bg-[#201311] p-5">
            <div>
              <div className="mb-3 flex items-center justify-between">
                <div className="inline-flex size-10 items-center justify-center rounded-xl bg-[#DBA01E]/15 text-[#DBA01E]">
                  <ShieldAlert className="size-5" />
                </div>
                <StatusBadge
                  status="PARTIAL"
                  theme="dark"
                  label="Hybrid Boundary"
                  className="text-[9.5px]"
                />
              </div>
              <h3 className="font-serif text-[18px] font-bold text-[#FAF0EE]">
                Browser Anti-Cheat Is Only a Deterrent
              </h3>
              <p className="mt-2 text-[12.5px] leading-relaxed text-[#A49896]">
                Tab-switch alerts and DevTools warnings discourage casual cheating, but any
                client-side check can be bypassed. True integrity relies on server deadlines, hidden
                answer keys, and rate limits.
              </p>
            </div>

            <div className="mt-3 space-y-2 rounded-xl border border-[#FAF0EE]/10 bg-[#FAF0EE]/[0.04] p-3 text-[11px] text-[#E4D9D7]">
              <div className="font-bold uppercase tracking-wider text-[#93C3CA]">
                Access Control Matrix · §3.7 Table 3.2
              </div>
              <div className="grid grid-cols-3 gap-2 text-[10.5px]">
                <div>
                  <span className="font-bold text-[#FAF0EE]">Guest:</span> Public{" "}
                  <code className="font-mono">/library</code> &amp;{" "}
                  <code className="font-mono">/exams</code> view
                </div>
                <div>
                  <span className="font-bold text-[#DBA01E]">Student:</span> Dashboard, exams,
                  withdrawals
                </div>
                <div>
                  <span className="font-bold text-[#EEA599]">Staff:</span>{" "}
                  <code className="font-mono">/admin</code> 26 sections server-gated
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-[#DE7A6A]/35 bg-[#873226]/15 p-4 text-[#FAF0EE]">
            <div className="flex items-baseline justify-between">
              <span className="font-serif text-2xl font-bold text-[#DBA01E] s2e-deck-tabular">
                <CountText text="51 / 52 · 20 / 21" at={2} />
              </span>
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                Guards &amp; CI Suites
              </span>
            </div>
            <p className="mt-1 text-[11.5px] text-[#E4D9D7]">
              302 server functions audited · Unmerged security hardening branch &amp; legal review
              queued next (§6.1.5).
            </p>
          </div>
        </div>
      </div>
    </SlideShell>
  );
}
