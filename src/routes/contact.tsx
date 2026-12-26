import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  FileWarning,
  Globe,
  HelpCircle,
  Lightbulb,
  Loader2,
  Mail,
  Megaphone,
  MessageSquare,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { SupportLink } from "@/components/support-link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/use-auth";
import { unwrap } from "@/lib/api/client";
import { submitInquiryFn } from "@/lib/api/contact.functions";
import {
  INQUIRY_PLACEMENTS,
  INQUIRY_PLACEMENT_LABELS,
  INQUIRY_TOPICS,
  INQUIRY_TOPIC_META,
  submitInquirySchema,
  type InquiryPlacement,
  type InquiryTopic,
} from "@/lib/platform/contact-schemas";
import { PROMO_PLACEMENTS, PROMO_PLACEMENT_LABELS } from "@/lib/platform/constants";
import { buildBreadcrumbSchema, buildSeoHead, JsonLd } from "@/lib/seo-metadata";
import { cn } from "@/lib/utils";

const TOPIC_ICONS: Record<InquiryTopic, typeof Megaphone> = {
  promotion: Megaphone,
  partnership: Users,
  support: HelpCircle,
  content: FileWarning,
  feedback: Lightbulb,
  other: MessageSquare,
};

const DURATION_PRESETS = [7, 14, 30, 90] as const;

type ContactSearch = {
  topic?: InquiryTopic;
  placement?: InquiryPlacement;
};

export const Route = createFileRoute("/contact")({
  validateSearch: (raw: Record<string, unknown>): ContactSearch => {
    const t = typeof raw.topic === "string" ? raw.topic.toLowerCase() : "";
    const p = typeof raw.placement === "string" ? raw.placement.toLowerCase() : "";
    return {
      topic: (INQUIRY_TOPICS as readonly string[]).includes(t)
        ? (t as InquiryTopic)
        : undefined,
      placement: (INQUIRY_PLACEMENTS as readonly string[]).includes(p)
        ? (p as InquiryPlacement)
        : undefined,
    };
  },
  head: () =>
    buildSeoHead({
      title: "Contact & Promote — Study2Earn",
      description:
        "Request a promotion or sponsorship, propose a university partnership, get account support, or send feedback to Study2Earn Ethiopia.",
      path: "/contact",
      keywords:
        "Study2Earn contact, advertise Ethiopian students, sponsor Study2Earn, university partnership Ethiopia, support",
    }),
  component: ContactPage,
});

function ContactPage() {
  const search = Route.useSearch();
  const { loggedIn, user } = useAuth();
  const [mounted, setMounted] = useState(false);

  const [topic, setTopic] = useState<InquiryTopic>(search.topic ?? "promotion");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [organization, setOrganization] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [placement, setPlacement] = useState<InquiryPlacement>(search.placement ?? "bundle");
  const [durationDays, setDurationDays] = useState<string>("30");
  const [budgetEtb, setBudgetEtb] = useState<string>("");
  const [companyTrap, setCompanyTrap] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{ refCode: string; topic: InquiryTopic } | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Keep topic/placement aligned when user follows another link into /contact?topic=...
  useEffect(() => {
    if (search.topic) setTopic(search.topic);
    if (search.placement) setPlacement(search.placement);
  }, [search.topic, search.placement]);

  // Pre-fill signed-in student/staff details once after hydration without overwriting edits.
  useEffect(() => {
    if (!mounted || !loggedIn || !user) return;
    setName((prev) => prev || user.name || "");
    setEmail((prev) => prev || user.email || "");
    setOrganization((prev) => prev || user.university || "");
  }, [mounted, loggedIn, user]);

  const meta = INQUIRY_TOPIC_META[topic];
  const isPromo = topic === "promotion";

  const copyRef = async () => {
    if (!receipt) return;
    try {
      await navigator.clipboard.writeText(receipt.refCode);
      setCopiedRef(true);
      toast.success("Reference code copied");
      window.setTimeout(() => setCopiedRef(false), 1800);
    } catch {
      toast.error("Could not copy — select the code manually.");
    }
  };

  const resetForm = () => {
    setSubject("");
    setMessage("");
    setBudgetEtb("");
    setWebsiteUrl("");
    setFieldErrors({});
    setFormError(null);
    setReceipt(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const parsedBudget =
      isPromo && budgetEtb.trim() !== "" ? Number(budgetEtb.replace(/,/g, "")) : null;
    const parsedDuration =
      isPromo && durationDays.trim() !== "" ? Number(durationDays) : null;

    if (parsedBudget !== null && (!Number.isFinite(parsedBudget) || parsedBudget < 0)) {
      setFieldErrors({ budgetEtb: "Enter a valid ETB amount." });
      return;
    }
    if (
      parsedDuration !== null &&
      (!Number.isFinite(parsedDuration) || parsedDuration < 1 || parsedDuration > 365)
    ) {
      setFieldErrors({ durationDays: "Enter between 1 and 365 days." });
      return;
    }

    const payload = {
      topic,
      name,
      email,
      phone: phone || null,
      organization: organization || null,
      subject,
      message,
      budgetEtb: parsedBudget !== null ? Math.round(parsedBudget) : null,
      placement: isPromo ? placement : null,
      durationDays: parsedDuration !== null ? Math.round(parsedDuration) : null,
      websiteUrl: websiteUrl || null,
      companyTrap,
    };

    const check = submitInquirySchema.safeParse(payload);
    if (!check.success) {
      const next: Record<string, string> = {};
      for (const issue of check.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!next[key]) next[key] = issue.message;
      }
      setFieldErrors(next);
      setFormError(check.error.issues[0]?.message ?? "Check the highlighted fields.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await unwrap(submitInquiryFn({ data: payload }));
      setReceipt({ refCode: res.refCode, topic });
      toast.success("Message received", {
        description: `Reference code: ${res.refCode}`,
      });
    } catch (err) {
      const msg = (err as Error)?.message || "Could not send your message. Please try again.";
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <JsonLd
        data={buildBreadcrumbSchema([
          { name: "Home", path: "/" },
          { name: "Contact & Promote", path: "/contact" },
        ])}
      />
      <SiteHeader />

      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden border-b border-sky-200/80 dark:border-slate-800 bg-gradient-to-br from-white via-sky-50/95 to-blue-100/75 dark:from-[color:var(--s2e-night-1,#090e1a)] dark:via-[color:var(--s2e-night-2,#0d172e)] dark:to-[color:var(--s2e-night-3,#0c1c38)] px-4 sm:px-6 py-12 sm:py-14">
          <div className="pointer-events-none absolute -right-20 -top-20 size-72 rounded-full bg-sky-300/25 dark:bg-sky-500/15 blur-3xl" />
          <div className="pointer-events-none absolute -left-16 bottom-0 size-52 rounded-full bg-amber-300/20 dark:bg-amber-500/10 blur-3xl" />
          <div className="relative mx-auto max-w-5xl">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-sky-200 dark:border-white/15 bg-white/90 dark:bg-white/10 px-3.5 py-1 text-xs font-bold uppercase tracking-widest text-sky-700 dark:text-sky-300">
              <Sparkles className="size-3.5" /> Contact &amp; Promote
            </div>
            <h1 className="font-serif text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white">
              Promote with us, partner, or reach our team
            </h1>
            <p className="mt-2.5 max-w-2xl text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              Ask about sponsor placements across Study2Earn, university collaborations, content
              updates, or account support. Every message goes directly into our team inbox with a
              trackable reference code.
            </p>
          </div>
        </section>

        <div className="mx-auto max-w-5xl px-4 sm:px-6 py-8 sm:py-12">
          {/* Topic Selector */}
          <div className="mb-8">
            <p className="mb-3 text-xs font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">
              What are you contacting us about?
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {INQUIRY_TOPICS.map((key) => {
                const info = INQUIRY_TOPIC_META[key];
                const Icon = TOPIC_ICONS[key];
                const active = topic === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setTopic(key);
                      if (receipt) setReceipt(null);
                    }}
                    aria-pressed={active}
                    className={cn(
                      "group rounded-2xl border p-4 text-left transition-all duration-200 cursor-pointer",
                      active
                        ? "border-sky-500 bg-white dark:bg-slate-900 shadow-md ring-2 ring-sky-500/20 dark:border-sky-400"
                        : "border-slate-200/90 dark:border-slate-800 bg-white/80 dark:bg-slate-900/60 hover:border-sky-300 dark:hover:border-slate-700 hover:bg-white dark:hover:bg-slate-900",
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={cn(
                          "grid size-9 place-items-center rounded-xl border transition-colors",
                          active
                            ? "border-sky-500 bg-gradient-to-br from-sky-500 to-blue-600 text-white"
                            : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 group-hover:text-sky-600 dark:group-hover:text-sky-300",
                        )}
                      >
                        <Icon className="size-4" />
                      </span>
                      {key === "promotion" && (
                        <span className="rounded-full border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                          Ads
                        </span>
                      )}
                    </div>
                    <p className="mt-3 text-sm font-bold text-slate-900 dark:text-white">
                      {info.label}
                    </p>
                    <p className="text-[11px] font-medium text-sky-700/80 dark:text-sky-300/80">
                      {info.am}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                      {info.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Main Form / Receipt */}
            <div className="lg:col-span-8">
              {receipt ? (
                <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800/80 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-sm">
                  <div className="flex items-start gap-4">
                    <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="size-6" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h2 className="font-serif text-2xl font-bold text-slate-900 dark:text-white">
                        Request sent!
                      </h2>
                      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                        Your <strong>{INQUIRY_TOPIC_META[receipt.topic].label}</strong> message has
                        been saved to our team inbox. Keep your reference code below if you follow
                        up on Telegram or email.
                      </p>
                    </div>
                  </div>

                  <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-4 py-3">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">
                        Reference Code
                      </p>
                      <p className="font-mono text-lg font-bold tracking-wide text-slate-900 dark:text-white">
                        {receipt.refCode}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={copyRef}
                      className="gap-1.5"
                    >
                      {copiedRef ? (
                        <Check className="size-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="size-3.5" />
                      )}
                      {copiedRef ? "Copied" : "Copy code"}
                    </Button>
                  </div>

                  <div className="mt-6 flex flex-wrap gap-3">
                    <Button type="button" onClick={resetForm} className="gap-1.5">
                      <Send className="size-3.5" /> Send another message
                    </Button>
                    <Button type="button" variant="outline" asChild>
                      <a
                        href="https://t.me/Study2EarnEthiopia"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Message on Telegram
                      </a>
                    </Button>
                    <Button type="button" variant="ghost" asChild>
                      <Link to="/help">Back to Help Center</Link>
                    </Button>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={handleSubmit}
                  noValidate
                  className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-7 shadow-sm space-y-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-4">
                    <div>
                      <h2 className="font-serif text-xl font-bold text-slate-900 dark:text-white">
                        {meta.label}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {meta.description}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                        meta.badgeClass,
                      )}
                    >
                      {meta.short}
                    </span>
                  </div>

                  {formError && (
                    <div
                      role="alert"
                      className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/50 px-4 py-3 text-sm text-rose-800 dark:text-rose-200"
                    >
                      {formError}
                    </div>
                  )}

                  {/* Honeypot field for spam bots */}
                  <div className="sr-only" aria-hidden="true">
                    <Label htmlFor="contact-company-trap">Leave this empty</Label>
                    <input
                      id="contact-company-trap"
                      type="text"
                      tabIndex={-1}
                      autoComplete="off"
                      value={companyTrap}
                      onChange={(e) => setCompanyTrap(e.target.value)}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="contact-name">
                        Full name <span className="text-rose-500">*</span>
                      </Label>
                      <Input
                        id="contact-name"
                        name="name"
                        required
                        placeholder="Abebe Kebede"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        aria-invalid={Boolean(fieldErrors.name)}
                      />
                      {fieldErrors.name && (
                        <p className="text-xs text-rose-600 dark:text-rose-400">
                          {fieldErrors.name}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="contact-email">
                        Email address <span className="text-rose-500">*</span>
                      </Label>
                      <Input
                        id="contact-email"
                        name="email"
                        type="email"
                        required
                        placeholder="you@example.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        aria-invalid={Boolean(fieldErrors.email)}
                      />
                      {fieldErrors.email && (
                        <p className="text-xs text-rose-600 dark:text-rose-400">
                          {fieldErrors.email}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="contact-phone">Phone or Telegram handle</Label>
                      <Input
                        id="contact-phone"
                        name="phone"
                        placeholder="+251 9... or @username"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="contact-org">
                        {isPromo ? "Brand / Company / Channel" : "University / Organization"}
                      </Label>
                      <Input
                        id="contact-org"
                        name="organization"
                        placeholder={
                          isPromo
                            ? "e.g., Abyssinia Tutoring"
                            : "e.g., Debre Berhan University"
                        }
                        value={organization}
                        onChange={(e) => setOrganization(e.target.value)}
                      />
                    </div>
                  </div>

                  {/* Dedicated Promotion / Advertising fields */}
                  {isPromo && (
                    <div className="rounded-xl border border-amber-200/80 dark:border-amber-900/70 bg-amber-50/50 dark:bg-amber-950/20 p-4 space-y-4">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                        <Megaphone className="size-3.5" /> Promotion details (optional)
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <Label htmlFor="contact-placement">Preferred ad placement</Label>
                          <Select
                            value={placement}
                            onValueChange={(v) => setPlacement(v as InquiryPlacement)}
                          >
                            <SelectTrigger id="contact-placement" className="bg-white dark:bg-slate-900">
                              <SelectValue placeholder="Choose placement" />
                            </SelectTrigger>
                            <SelectContent>
                              {INQUIRY_PLACEMENTS.map((p) => (
                                <SelectItem key={p} value={p}>
                                  {INQUIRY_PLACEMENT_LABELS[p]}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-1.5">
                          <Label htmlFor="contact-budget">Estimated budget (ETB)</Label>
                          <Input
                            id="contact-budget"
                            name="budgetEtb"
                            type="number"
                            min={0}
                            step={100}
                            placeholder="e.g., 5000"
                            value={budgetEtb}
                            onChange={(e) => setBudgetEtb(e.target.value)}
                            className="bg-white dark:bg-slate-900"
                            aria-invalid={Boolean(fieldErrors.budgetEtb)}
                          />
                          {fieldErrors.budgetEtb && (
                            <p className="text-xs text-rose-600 dark:text-rose-400">
                              {fieldErrors.budgetEtb}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <Label htmlFor="contact-duration">Campaign duration (days)</Label>
                          <div className="flex items-center gap-2">
                            <Input
                              id="contact-duration"
                              name="durationDays"
                              type="number"
                              min={1}
                              max={365}
                              placeholder="30"
                              value={durationDays}
                              onChange={(e) => setDurationDays(e.target.value)}
                              className="w-24 bg-white dark:bg-slate-900"
                            />
                            <div className="flex flex-wrap gap-1">
                              {DURATION_PRESETS.map((d) => (
                                <button
                                  key={d}
                                  type="button"
                                  onClick={() => setDurationDays(String(d))}
                                  className={cn(
                                    "rounded-lg border px-2 py-1 text-[11px] font-semibold transition cursor-pointer",
                                    durationDays === String(d)
                                      ? "border-amber-500 bg-amber-500 text-white"
                                      : "border-amber-200 dark:border-amber-800 bg-white dark:bg-slate-900 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-950",
                                  )}
                                >
                                  {d}d
                                </button>
                              ))}
                            </div>
                          </div>
                          {fieldErrors.durationDays && (
                            <p className="text-xs text-rose-600 dark:text-rose-400">
                              {fieldErrors.durationDays}
                            </p>
                          )}
                        </div>

                        <div className="space-y-1.5">
                          <Label htmlFor="contact-website">Website or Telegram link</Label>
                          <div className="relative">
                            <Globe className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
                            <Input
                              id="contact-website"
                              name="websiteUrl"
                              placeholder="https://..."
                              value={websiteUrl}
                              onChange={(e) => setWebsiteUrl(e.target.value)}
                              className="pl-8 bg-white dark:bg-slate-900"
                              aria-invalid={Boolean(fieldErrors.websiteUrl)}
                            />
                          </div>
                          {fieldErrors.websiteUrl && (
                            <p className="text-xs text-rose-600 dark:text-rose-400">
                              {fieldErrors.websiteUrl}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <Label htmlFor="contact-subject">
                      Subject <span className="text-rose-500">*</span>
                    </Label>
                    <Input
                      id="contact-subject"
                      name="subject"
                      required
                      placeholder={meta.subjectHint}
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      aria-invalid={Boolean(fieldErrors.subject)}
                    />
                    {fieldErrors.subject && (
                      <p className="text-xs text-rose-600 dark:text-rose-400">
                        {fieldErrors.subject}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="contact-message">
                        Message <span className="text-rose-500">*</span>
                      </Label>
                      <span className="text-[11px] tabular-nums text-slate-400">
                        {message.length}/3000
                      </span>
                    </div>
                    <Textarea
                      id="contact-message"
                      name="message"
                      required
                      rows={5}
                      maxLength={3000}
                      placeholder={meta.messageHint}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      aria-invalid={Boolean(fieldErrors.message)}
                    />
                    {fieldErrors.message && (
                      <p className="text-xs text-rose-600 dark:text-rose-400">
                        {fieldErrors.message}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                    <p className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <ShieldCheck className="size-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      Only visible to Study2Earn admins &amp; editors.
                    </p>
                    <Button
                      type="submit"
                      disabled={submitting}
                      className="gap-2 bg-gradient-to-r from-sky-500 to-blue-600 text-white hover:brightness-110 shadow-sm"
                    >
                      {submitting ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Send className="size-4" />
                      )}
                      {submitting
                        ? "Sending…"
                        : isPromo
                          ? "Send Promotion Request"
                          : "Send Message"}
                    </Button>
                  </div>
                </form>
              )}
            </div>

            {/* Sidebar info cards */}
            <aside className="lg:col-span-4 space-y-4">
              <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">
                  Direct channels
                </h3>

                <a
                  href="https://t.me/Study2EarnEthiopia"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-3 rounded-xl border border-sky-200/80 dark:border-sky-900/70 bg-sky-50/70 dark:bg-sky-950/30 p-3 transition hover:border-sky-400"
                >
                  <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-sky-500 text-white">
                    <Send className="size-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      Telegram Channel
                    </p>
                    <p className="truncate text-[11px] text-sky-700 dark:text-sky-300">
                      @Study2EarnEthiopia
                    </p>
                  </div>
                  <ArrowRight className="size-3.5 text-sky-500 shrink-0" />
                </a>

                <div className="flex items-start gap-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-3">
                  <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                    <Mail className="size-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      Support Email
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 break-all">
                      <SupportLink className="font-semibold text-sky-600 dark:text-sky-400 hover:underline" />
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 text-xs text-slate-500 dark:text-slate-400 pt-1">
                  <Building2 className="size-4 shrink-0 text-slate-400 mt-0.5" />
                  <p>
                    Looking for quick answers on XP, mock exams, or payouts? Check the{" "}
                    <Link to="/help" className="font-semibold text-sky-600 dark:text-sky-400 hover:underline">
                      Help Center
                    </Link>
                    .
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-amber-200/80 dark:border-amber-900/70 bg-gradient-to-br from-amber-50/70 to-white dark:from-amber-950/25 dark:to-slate-900 p-5 shadow-sm space-y-3">
                <div className="flex items-center gap-2">
                  <Megaphone className="size-4 text-amber-600 dark:text-amber-400" />
                  <h3 className="text-xs font-bold uppercase tracking-widest text-amber-800 dark:text-amber-300">
                    Available ad placements
                  </h3>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  All sponsored banners are clearly labeled and reviewed before going live.
                </p>
                <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                  {PROMO_PLACEMENTS.map((p) => (
                    <li key={p} className="flex items-center gap-2">
                      <span className="size-1.5 rounded-full bg-amber-500 shrink-0" />
                      <button
                        type="button"
                        onClick={() => {
                          setTopic("promotion");
                          setPlacement(p);
                          setReceipt(null);
                        }}
                        className="text-left hover:text-amber-700 dark:hover:text-amber-300 hover:underline cursor-pointer"
                      >
                        {PROMO_PLACEMENT_LABELS[p]}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </aside>
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
