import { useLiveRates } from "@/hooks/use-live-rates";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, BookOpen, Coins, FileText, Mail, Shield, Users } from "lucide-react";

import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import { SupportLink } from "@/components/support-link";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of Service — Study2Earn" },
      {
        name: "description",
        content: "Terms of Service for Study2Earn, a study app for Ethiopian university students.",
      },
    ],
  }),
  component: TermsPage,
});

const SECTIONS = [
  { id: "eligibility", label: "1. Eligibility" },
  { id: "account", label: "2. Account" },
  { id: "rewards", label: "3. Rewards & Payouts" },
  { id: "content", label: "4. Content" },
  { id: "prohibited", label: "5. Prohibited Uses" },
  { id: "disclaimer", label: "6. Disclaimer" },
  { id: "changes", label: "7. Changes to Terms" },
  { id: "contact", label: "8. Contact" },
];

function TermsPage() {
  const rates = useLiveRates();
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <SiteHeader />
      <main className="flex-1">
        {/* Hero */}
        <div className="relative overflow-hidden bg-gradient-to-br from-white via-sky-50/95 to-blue-100/80 dark:from-[color:var(--s2e-night-1,#090e1a)] dark:via-[color:var(--s2e-night-2,#0d172e)] dark:to-[color:var(--s2e-night-3,#0c1c38)] px-6 py-14 text-slate-900 dark:text-white border-b border-sky-200/80 dark:border-slate-800">
          <div className="pointer-events-none absolute -right-16 -top-16 size-64 rounded-full bg-sky-300/25 dark:bg-sky-500/15 blur-3xl" />
          <div className="relative mx-auto max-w-3xl">
            <Link
              to="/"
              className="mb-6 inline-flex items-center gap-2 text-sm text-slate-600 dark:text-white/60 hover:text-sky-700 dark:hover:text-white transition-colors"
            >
              <ArrowLeft className="size-3.5" /> Back to home
            </Link>
            <div className="mb-4 flex items-center gap-3">
              <div className="size-10 rounded-xl bg-sky-100 dark:bg-white/10 border border-sky-200 dark:border-transparent grid place-items-center">
                <FileText className="size-5 text-sky-600 dark:text-sky-400" />
              </div>
              <div>
                <h1 className="font-serif text-3xl font-bold text-slate-900 dark:text-white">
                  Terms of Service
                </h1>
                <p className="text-sm text-slate-500 dark:text-white/50">
                  Last updated: 29 December 2026
                </p>
              </div>
            </div>
            <p className="mt-2 text-slate-600 dark:text-slate-300 max-w-lg text-sm leading-relaxed">
              By accessing or using Study2Earn you agree to be bound by these terms. Please read
              them carefully.
            </p>
          </div>
        </div>

        <div className="mx-auto max-w-3xl px-6 py-12">
          <div className="lg:grid lg:grid-cols-[220px_1fr] lg:gap-12">
            {/* Sticky TOC */}
            <aside className="hidden lg:block">
              <nav className="sticky top-24 space-y-1">
                <p className="mb-3 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  Contents
                </p>
                {SECTIONS.map((s) => (
                  <a
                    key={s.id}
                    href={`#${s.id}`}
                    className="block rounded-lg px-3 py-2 text-xs font-medium text-slate-500 transition-colors hover:bg-white hover:text-brand-navy"
                  >
                    {s.label}
                  </a>
                ))}
              </nav>
            </aside>

            {/* Content */}
            <div className="space-y-10 text-sm leading-relaxed text-slate-600">
              <Section id="eligibility" icon={Users} title="1. Eligibility">
                <p>
                  Study2Earn is a study app for Ethiopian university students. You must be at least
                  15 years old to create an account. By registering, you confirm that all
                  information you provide is accurate and up to date.
                </p>
                <p className="mt-3">
                  Study2Earn is a preview service and is free to use. Commercial use (reselling
                  content, automated access, or bulk scraping) is not permitted.
                </p>
              </Section>

              <Section id="account" icon={Shield} title="2. Account">
                <p>
                  You are responsible for maintaining the confidentiality of your login credentials.
                  Do not share your account with others. Notify us immediately at{" "}
                  <SupportLink className="font-semibold text-brand-navy hover:underline" /> if you
                  suspect unauthorised access.
                </p>
                <p className="mt-3">
                  We reserve the right to suspend or terminate accounts that violate these terms,
                  including accounts showing signs of automated activity or fraudulent XP
                  accumulation.
                </p>
              </Section>

              <Section id="rewards" icon={Coins} title="3. Rewards & Payouts">
                <p>
                  XP you earn by reading and by passing exams marked with XP can be redeemed for
                  catalog items or withdrawn at a rate of{" "}
                  <strong className="text-brand-navy">{rates.rate} XP = 1 ETB</strong>. The minimum
                  withdrawal threshold is{" "}
                  <strong className="text-brand-navy">
                    {rates.minEtb} ETB ({rates.minXp.toLocaleString()} XP)
                  </strong>
                  .
                </p>
                <ul className="mt-3 space-y-2 list-none">
                  {[
                    "XP that staff add for a promotion is promotional XP. It can be spent in the app but not withdrawn, and it is spent before the XP you earned.",
                    "Exams shown as practice pay no XP. An exam marked with XP pays once, on your first pass.",
                    "A staff member reviews every withdrawal before it is paid. We may ask you to confirm that the account is yours. We do not check identity documents.",
                    "Minimum and maximum amounts, and the USDT rate, are shown on the Rewards page before you send a request. The rate shown when you send it is used for that request.",
                    "If a request is rejected, the XP goes back to your balance.",
                    "Referral bonuses are paid once both people have a confirmed email and the invited friend has passed an XP exam or read for 30 minutes. Limits apply, and self-referrals and duplicate accounts do not count.",
                    "We aim to pay approved requests within 3 to 5 business days, but this is not guaranteed. Banks and payment services can take longer.",
                    "XP is a reward for study. It is not money, a deposit or an investment until a withdrawal is paid.",
                    "We may hold or remove XP that came from fraud, automation or an error, and will tell you why if you ask.",
                  ].map((item, i) => (
                    <li key={i} className="flex items-start gap-2.5">
                      <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand-gold" />
                      {item}
                    </li>
                  ))}
                </ul>
              </Section>

              <Section id="content" icon={BookOpen} title="4. Content">
                <p>
                  Course materials on Study2Earn are based on the freshman curriculum. Study2Earn is
                  a supplementary study tool, and its certificates record activity in the app only:
                  they are not academic qualifications. It is not an official MoE product and is not
                  endorsed or accredited by the Ministry or any university.
                </p>
                <p className="mt-3">
                  AI-generated MCQs and study summaries are produced algorithmically for educational
                  purposes. They reflect curriculum content but should not be treated as definitive
                  exam predictions. Study2Earn makes no guarantee that any specific question will
                  appear on the national exam.
                </p>
                <p className="mt-3">
                  Users may not reproduce, distribute, or commercially exploit any content from the
                  platform without written permission.
                </p>
              </Section>

              <Section id="prohibited" icon={Shield} title="5. Prohibited Uses">
                <p>You agree not to:</p>
                <ul className="mt-3 space-y-2 list-none">
                  {[
                    "Use automated scripts, bots, or other tools to artificially accumulate XP or manipulate leaderboard rankings.",
                    "Attempt to reverse-engineer, decompile, or exploit the platform's backend systems.",
                    "Upload content that is illegal, offensive, or violates third-party intellectual property rights.",
                    "Create multiple accounts to circumvent XP or referral limits.",
                    "Misrepresent your identity or impersonate another student or administrator.",
                  ].map((item, i) => (
                    <li key={i} className="flex items-start gap-2.5">
                      <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-red-400" />
                      {item}
                    </li>
                  ))}
                </ul>
                <p className="mt-3">
                  We may suspend an account that breaks these rules and hold its pending payouts
                  while we review it. XP that was earned by breaking them may be removed.
                </p>
              </Section>

              <Section id="disclaimer" icon={FileText} title="6. Disclaimer">
                <p>
                  Study2Earn is provided <strong className="text-brand-navy">"as is"</strong> during
                  the preview season. We do not guarantee uninterrupted service, specific exam
                  results, or that content is free of errors. Our questions are for practice only
                  and are not official exam questions.
                </p>
                <p className="mt-3">
                  To the maximum extent permitted by Ethiopian law, Study2Earn and its operators are
                  not liable for any indirect, incidental, or consequential damages arising from
                  your use of the platform.
                </p>
              </Section>

              <Section id="changes" icon={FileText} title="7. Changes to Terms">
                <p>
                  We may update these terms from time to time. We will post the new version here
                  with its date, and show a notice in the app for important changes. Continued use
                  of the platform after the effective date constitutes acceptance of the updated
                  terms.
                </p>
              </Section>

              <Section id="contact" icon={Mail} title="8. Contact">
                <p>Questions about these terms? Reach us at:</p>
                <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4">
                  <p className="font-semibold text-brand-navy">Study2Earn Support</p>
                  <SupportLink className="text-brand-gold hover:underline font-medium" />
                </div>
              </Section>

              <div className="rounded-xl border border-slate-200 bg-white p-5 text-center">
                <p className="text-xs text-slate-400">Also read our</p>
                <Link
                  to="/privacy"
                  className="mt-1 inline-block font-semibold text-brand-navy hover:underline decoration-brand-gold underline-offset-4"
                >
                  Privacy Policy →
                </Link>
              </div>
            </div>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

function Section({
  id,
  icon: Icon,
  title,
  children,
}: {
  id: string;
  icon: typeof FileText;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-24">
      <div className="flex items-center gap-3 mb-4">
        <div className="size-8 rounded-lg bg-brand-navy/5 grid place-items-center shrink-0">
          <Icon className="size-4 text-brand-navy" />
        </div>
        <h2 className="font-serif text-lg font-bold text-brand-navy">{title}</h2>
      </div>
      <div className="pl-11">{children}</div>
    </section>
  );
}
