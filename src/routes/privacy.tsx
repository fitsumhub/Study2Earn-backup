import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Database, Eye, FileText, Lock, Mail, Shield, Trash2 } from "lucide-react";

import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import { SupportLink } from "@/components/support-link";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy — Study2Earn" },
      {
        name: "description",
        content: "Privacy Policy for Study2Earn — how we collect, use, and protect your data.",
      },
    ],
  }),
  component: PrivacyPage,
});

const SECTIONS = [
  { id: "collect", label: "1. What We Collect" },
  { id: "use", label: "2. How We Use It" },
  { id: "storage", label: "3. Data Storage" },
  { id: "sharing", label: "4. Data Sharing" },
  { id: "rights", label: "5. Your Rights" },
  { id: "cookies", label: "6. Cookies" },
  { id: "children", label: "7. Children's Privacy" },
  { id: "contact", label: "8. Contact" },
];

function PrivacyPage() {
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
                <Shield className="size-5 text-sky-600 dark:text-sky-400" />
              </div>
              <div>
                <h1 className="font-serif text-3xl font-bold text-slate-900 dark:text-white">
                  Privacy Policy
                </h1>
                <p className="text-sm text-slate-500 dark:text-white/50">
                  Last updated: 29 December 2026
                </p>
              </div>
            </div>
            <p className="mt-2 text-slate-600 dark:text-slate-300 max-w-lg text-sm leading-relaxed">
              This page explains what Study2Earn stores about you, where it is kept, who receives
              it, and what you can ask us to do.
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
              <Section id="collect" icon={Database} title="1. What We Collect">
                <p>We store the following on our servers:</p>
                <div className="mt-4 space-y-3">
                  {[
                    {
                      label: "Account",
                      desc: "Your name, email address, university and department, profile photo if you add one, language, and a one-way hash of your password. If you sign in with Google, we also store your Google account identifier.",
                    },
                    {
                      label: "Study and reading",
                      desc: "The active reading time our server counts while a book is open, the days you studied, your exam attempts with your answers and scores, bookmarks, and your notes and comments.",
                    },
                    {
                      label: "AI Study",
                      desc: "Files you upload, the text taken from them, the notes, cards and questions made from them, and your AI chat messages.",
                    },
                    {
                      label: "XP and rewards",
                      desc: "Every XP credit and debit, with its reason and date, your redemptions, and which certificates you claimed.",
                    },
                    {
                      label: "Referrals",
                      desc: "Who invited you or whom you invited, and whether the invite qualified. We compare email addresses and a scrambled form of the sign-up network address to find duplicate accounts.",
                    },
                    {
                      label: "Withdrawals",
                      desc: "The payout method, bank, account number and account name or Binance ID, the amount, the exchange rate used, the status and the transaction reference.",
                    },
                    {
                      label: "Security and visits",
                      desc: "A scrambled (hashed) form of your network address, your browser type, sign-in attempts, and page views. Staff actions are recorded in an audit log.",
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="flex gap-3 rounded-xl border border-slate-100 bg-white p-4"
                    >
                      <div className="mt-0.5 size-2 shrink-0 rounded-full bg-brand-gold" />
                      <div>
                        <p className="font-semibold text-brand-navy">{item.label}</p>
                        <p className="mt-0.5 text-slate-500">{item.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </Section>

              <Section id="use" icon={Eye} title="2. How We Use It">
                <p>Your data is used to:</p>
                <ul className="mt-3 space-y-2 list-none">
                  {[
                    "Sign you in and keep your account secure.",
                    "Count reading time, mark exams and work out the XP you earn. This happens on our server, not in your browser.",
                    "Review and pay withdrawals.",
                    "Make study material from files you choose to upload.",
                    "Send account emails, such as email confirmation and password reset.",
                    "Show a leaderboard with your name and XP. Your email and payout details are not shown.",
                    "Find duplicate accounts, false referrals and automated activity.",
                  ].map((item, i) => (
                    <li key={i} className="flex items-start gap-2.5">
                      <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand-navy" />
                      {item}
                    </li>
                  ))}
                </ul>
                <p className="mt-4">
                  Some pages can show ads or sponsor messages. If Google AdSense or Google Analytics
                  is switched on, Google receives information from your browser under its own
                  privacy policy.
                </p>
              </Section>

              <Section id="storage" icon={Lock} title="3. Data Storage">
                <p>
                  Your account, XP balance, reading time, exam results and withdrawals are stored in
                  a database on our servers. Your browser also keeps copies of some settings and
                  progress so pages load faster, but the server record is the one that counts.
                </p>
                <p className="mt-3">
                  Connections to the site are encrypted. Passwords are stored only as hashes. Payout
                  details can be opened by you and by staff who handle payments. No system is
                  completely secure, so use a password you do not use elsewhere.
                </p>
                <p className="mt-3">
                  We keep account, XP and exam records while your account is open. Notifications are
                  removed after 90 days, AI request logs after 30 days, and sign-in attempts after
                  about 2 days. Payment and XP records may be kept after an account closes where we
                  need them to settle payouts, resolve disputes or meet the law. We do not have an
                  automatic deletion date for inactive accounts.
                </p>
              </Section>

              <Section id="sharing" icon={Shield} title="4. Data Sharing">
                <p>
                  We do not sell your personal data. We share data only in the following limited
                  circumstances:
                </p>
                <ul className="mt-3 space-y-2 list-none">
                  {[
                    {
                      who: "Payments",
                      why: "Your bank and account number, Telebirr number or Binance ID are used by our staff to send you the money through that service.",
                    },
                    {
                      who: "Hosting",
                      why: "Vercel runs the site, Supabase hosts the database and sign-in, and Cloudflare stores uploaded files.",
                    },
                    {
                      who: "AI providers",
                      why: "When you use AI features, the text you submit or upload is sent to Google Gemini, Groq or OpenRouter to produce the answer. Do not upload private information about yourself or others.",
                    },
                    {
                      who: "Email and sign-in",
                      why: "Our email service receives your address to deliver account emails. Google is involved if you sign in with Google.",
                    },
                    {
                      who: "Authorities",
                      why: "We may disclose data where the law requires it.",
                    },
                  ].map((item) => (
                    <li key={item.who} className="flex items-start gap-2.5">
                      <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-slate-400" />
                      <span>
                        <strong className="text-brand-navy">{item.who}:</strong> {item.why}
                      </span>
                    </li>
                  ))}
                </ul>
              </Section>

              <Section id="rights" icon={Trash2} title="5. Your Rights">
                <p>You can ask us to do the following. Local law may give you further rights.</p>
                <div className="mt-4 grid sm:grid-cols-2 gap-3">
                  {[
                    {
                      label: "Access",
                      desc: "Request a copy of all personal data we hold about you.",
                    },
                    {
                      label: "Correct",
                      desc: "Change your profile details yourself, or ask us to correct anything else.",
                    },
                    {
                      label: "Delete",
                      desc: "Ask us to delete your account. There is no self-service button yet; staff handle each request. Some payment records may have to be kept.",
                    },
                    {
                      label: "Object",
                      desc: "Ask us to stop using your data for something that is not needed to run your account.",
                    },
                  ].map((right) => (
                    <div
                      key={right.label}
                      className="rounded-xl border border-slate-200 bg-white p-4"
                    >
                      <p className="font-bold text-brand-navy">{right.label}</p>
                      <p className="mt-1 text-xs text-slate-500">{right.desc}</p>
                    </div>
                  ))}
                </div>
                <p className="mt-4">
                  To make a request, use the contact page or write to{" "}
                  <SupportLink className="font-semibold text-brand-navy hover:underline" />.
                </p>
              </Section>

              <Section id="cookies" icon={Database} title="6. Cookies">
                <p>Study2Earn stores these in your browser:</p>
                <ul className="mt-3 space-y-2 list-none">
                  {[
                    {
                      name: "s2e_session, sb-…-auth-token",
                      purpose: "Keep you signed in. Removed when you sign out.",
                    },
                    {
                      name: "s2e_staff_2fa",
                      purpose: "For staff only: shows that the second sign-in step was completed.",
                    },
                    {
                      name: "s2e_user_theme, study2earn-theme",
                      purpose: "Remember the theme and the light or dark mode you picked.",
                    },
                    {
                      name: "study2earn-*",
                      purpose: "Copies of settings, progress and reading position on this device.",
                    },
                  ].map((c) => (
                    <li key={c.name} className="flex items-start gap-2.5">
                      <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-blue-400" />
                      <span>
                        <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-xs">
                          {c.name}
                        </code>{" "}
                        — {c.purpose}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="mt-3">
                  Google AdSense and Google Analytics set their own cookies on pages where they are
                  switched on.
                </p>
              </Section>

              <Section id="children" icon={Shield} title="7. Children's Privacy">
                <p>
                  Study2Earn is meant for university students aged 15 and older. We do not check
                  ages. If you believe a younger child has registered, please contact us so we can
                  review the account.
                </p>
              </Section>

              <Section id="contact" icon={Mail} title="8. Contact">
                <p>Privacy questions or data requests:</p>
                <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4">
                  <p className="font-semibold text-brand-navy">Study2Earn</p>
                  <SupportLink className="text-brand-gold hover:underline font-medium" />
                  <Link to="/contact" className="mt-1 block text-xs underline">
                    Open the contact page
                  </Link>
                </div>
              </Section>

              <div className="rounded-xl border border-slate-200 bg-white p-5 text-center">
                <p className="text-xs text-slate-400">Also read our</p>
                <Link
                  to="/terms"
                  className="mt-1 inline-block font-semibold text-brand-navy hover:underline decoration-brand-gold underline-offset-4"
                >
                  Terms of Service →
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
