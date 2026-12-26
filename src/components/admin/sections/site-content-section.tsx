import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  BookOpen,
  Building2,
  CheckCircle2,
  Download,
  GripVertical,
  HelpCircle,
  Landmark,
  Megaphone,
  MessageSquareQuote,
  MoveDown,
  MoveUp,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Upload,
} from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";

import { HeroCardManager, useHeroDraft } from "@/components/admin/hero-card-manager";
import {
  AdminEmptyState,
  AdminKpiCard,
  AdminSectionBanner,
  AdminSegmentedControl,
} from "@/components/admin/admin-ui";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { requestAuth } from "@/components/platform/auth-dialog";
import { usePlatformSession } from "@/hooks/use-platform-session";
import { useSiteContent } from "@/hooks/use-site-content";
import { roleCan } from "@/lib/platform/constants";
import {
  clearLegacySiteContent,
  readLegacySiteContent,
  type FaqEntry,
  type SiteContent,
  type TestimonialEntry,
} from "@/lib/site-content-store";
import { cn } from "@/lib/utils";

/** A labeled input bound to a field of the draft; nothing is published until Save changes. */
function LiveField({
  label,
  value,
  onCommit,
  multiline,
  placeholder,
  rows = 3,
}: {
  label: string;
  value: string;
  onCommit: (next: string) => void;
  multiline?: boolean;
  placeholder?: string;
  rows?: number;
}) {
  const id = useId();
  const Field = multiline ? Textarea : Input;

  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Field
        id={id}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onCommit(e.target.value)}
        {...(multiline ? { rows } : {})}
      />
    </div>
  );
}

type SectionTab = "all" | "hero" | "proof" | "sections" | "reviews" | "faqs";

/** Only a signed-in administrator may publish, so only they get the editor. */
export function SiteContentSection() {
  const { user, loading } = usePlatformSession();
  if (loading) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (user && roleCan(user.role, "academics.manage")) return <SiteContentEditor />;
  return (
    <Card className="rounded-2xl">
      <CardHeader>
        <CardTitle className="font-serif">Sign in to edit the site</CardTitle>
        <CardDescription>
          These changes are published to every visitor, so an administrator account is needed.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button onClick={() => void requestAuth("Sign in with an administrator account.")}>
          Sign in
        </Button>
      </CardContent>
    </Card>
  );
}

function SiteContentEditor() {
  const {
    content,
    revision,
    replaceContent,
    updateHero,
    updateTrustStripItem,
    updateAnnouncement,
    updateCohorts,
    addCohort,
    updateCohort,
    deleteCohort,
    updateTestimonialsMeta,
    addTestimonial,
    updateTestimonial,
    deleteTestimonial,
    updateExitExamHighlight,
    addFaq,
    updateFaq,
    deleteFaq,
    moveFaq,
    resetToDefaults,
    importContent,
    updateSection,
    updateHowItWorks,
    updateHowStep,
    dirty,
    saving,
    save,
    discard,
  } = useSiteContent({ editing: true });
  const hero = useHeroDraft();
  const unsaved = dirty || hero.dirty;
  const busy = saving || hero.saving;

  const saveAll = async () => {
    const results = await Promise.all([save(), hero.save()]);
    if (results.every(Boolean)) {
      clearLegacySiteContent();
      setLegacy(null);
      toast.success("Changes saved", { description: "Visitors can see them now." });
    }
  };
  const discardAll = () => {
    discard();
    hero.discard();
  };

  const fileRef = useRef<HTMLInputElement>(null);
  const [legacy, setLegacy] = useState<SiteContent | null>(null);
  useEffect(() => setLegacy(readLegacySiteContent()), []);
  const dropLegacy = () => {
    clearLegacySiteContent();
    setLegacy(null);
  };
  const [confirmReset, setConfirmReset] = useState(false);
  const [pendingDeleteFaq, setPendingDeleteFaq] = useState<FaqEntry | null>(null);
  const [pendingDeleteReview, setPendingDeleteReview] = useState<TestimonialEntry | null>(null);
  const [sectionTab, setSectionTab] = useState<SectionTab>("all");

  const exportJson = () => {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(content, null, 2)], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `site-content-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Site content exported");
  };

  const onImportFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      importContent(JSON.parse(await file.text()));
      toast.success("Imported. Press Save changes to publish.");
    } catch {
      toast.error("That file is not valid site-content JSON");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const showHero = sectionTab === "all" || sectionTab === "hero";
  const showProof = sectionTab === "all" || sectionTab === "proof";
  const showSections = sectionTab === "all" || sectionTab === "sections";
  const showReviews = sectionTab === "all" || sectionTab === "reviews";
  const showFaqs = sectionTab === "all" || sectionTab === "faqs";

  return (
    <div className="space-y-6">
      <AdminSectionBanner
        variant="navy"
        eyebrow="Published to every visitor"
        eyebrowIcon={Megaphone}
        title="Public Site Content"
        description="Every field below maps directly to the live homepage and site-wide banner. Nothing goes live until you press Save changes."
        badges={
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-400/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-200">
            <CheckCircle2 className="size-3" />
            {busy ? "Saving…" : unsaved ? "Unsaved changes" : "All changes saved"}
          </span>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              className="h-9 rounded-xl border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white cursor-pointer"
              asChild
            >
              <a href="/" target="_blank" rel="noopener noreferrer" className="gap-2">
                <ArrowUpRight className="size-4" />
                View homepage
              </a>
            </Button>
            <Button
              variant="outline"
              className="h-9 gap-2 rounded-xl border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white cursor-pointer"
              onClick={exportJson}
            >
              <Download className="size-4" />
              Export
            </Button>
            <Button
              variant="outline"
              className="h-9 gap-2 rounded-xl border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white cursor-pointer"
              onClick={() => fileRef.current?.click()}
            >
              <Upload className="size-4" />
              Import
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => void onImportFile(e.target.files?.[0])}
            />
            <Button
              variant="outline"
              className="h-9 gap-2 rounded-xl border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white cursor-pointer"
              onClick={() => setConfirmReset(true)}
            >
              <RotateCcw className="size-4" />
              Reset defaults
            </Button>
          </div>
        }
      />

      {legacy && revision === 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/50 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
          <span>
            This browser holds edits made earlier that visitors have never seen. Load them?
          </span>
          <span className="flex gap-2">
            <Button size="sm" onClick={() => replaceContent(legacy)}>
              Load my edits
            </Button>
            <Button size="sm" variant="outline" onClick={dropLegacy}>
              Discard them
            </Button>
          </span>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <AdminKpiCard
          label="Announcement"
          value={content.announcement.enabled ? "Live" : "Off"}
          sub={
            content.announcement.enabled ? "Shown above header on all pages" : "Currently hidden"
          }
          icon={Megaphone}
          accent={content.announcement.enabled ? "emerald" : "amber"}
        />
        <AdminKpiCard
          label="University cohorts"
          value={content.cohorts.enabled ? content.cohorts.items.length : "Off"}
          sub={content.cohorts.enabled ? "Badges under the hero" : "Bar hidden on /"}
          icon={Building2}
          accent="blue"
        />
        <AdminKpiCard
          label="Reviews"
          value={content.testimonials.items.length}
          sub={content.testimonials.badge || "Homepage testimonial cards"}
          icon={MessageSquareQuote}
          accent="violet"
        />
        <AdminKpiCard
          label="FAQ entries"
          value={content.faqs.length}
          sub="Shared across / and /login"
          icon={HelpCircle}
          accent="emerald"
        />
      </div>

      <div className="overflow-x-auto pb-1">
        <AdminSegmentedControl
          value={sectionTab}
          onChange={setSectionTab}
          options={[
            { key: "all", label: "All Sections" },
            { key: "hero", label: "Hero & Banner" },
            { key: "proof", label: "Cohorts & Stats" },
            { key: "sections", label: "Steps & CTAs" },
            { key: "reviews", label: "Reviews", count: content.testimonials.items.length },
            { key: "faqs", label: "FAQs", count: content.faqs.length },
          ]}
        />
      </div>

      {showHero && <HeroCardManager hero={hero} />}

      {/* Live Preview matching the actual user-side homepage hero */}
      {showHero && (
        <Card className="admin-3d-card overflow-hidden rounded-2xl bg-card">
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="font-serif text-slate-900 dark:text-white">
                  Live Hero Preview
                </CardTitle>
                <CardDescription>
                  Matches the actual layout, buttons, and trust pills visitors see on `/`.
                </CardDescription>
              </div>
              <a
                href="/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:underline dark:text-sky-300"
              >
                Open live page
                <ArrowUpRight className="size-3.5" />
              </a>
            </div>
          </CardHeader>
          <CardContent>
            <div className="overflow-hidden rounded-2xl border border-sky-200/80 bg-gradient-to-b from-white via-sky-50/80 to-blue-100/60 text-slate-900 shadow-xs dark:border-slate-800 dark:from-[#090e1a] dark:via-[#0d172e] dark:to-[#090e1a] dark:text-white">
              {content.announcement.enabled && content.announcement.message && (
                <div className="border-b border-sky-200/80 bg-sky-50/95 px-4 py-2 text-center text-xs font-medium text-slate-800 dark:border-slate-800 dark:bg-[#070c18] dark:text-slate-200">
                  <span className="inline-flex flex-wrap items-center justify-center gap-2">
                    <Megaphone className="size-3.5 text-sky-600 dark:text-sky-400" />
                    <span>{content.announcement.message}</span>
                    {content.announcement.linkLabel && (
                      <span className="font-bold text-sky-700 underline dark:text-sky-300">
                        {content.announcement.linkLabel}
                      </span>
                    )}
                  </span>
                </div>
              )}

              <div className="p-5 sm:p-7">
                <div className="mb-4 inline-flex flex-wrap items-center gap-2 rounded-full border border-sky-200/90 bg-white/95 p-1 pr-3.5 shadow-2xs dark:border-sky-500/30 dark:bg-slate-900/80">
                  <span className="flex items-center gap-1.5 rounded-full bg-gradient-to-r from-sky-500 to-blue-600 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                    <span className="size-1.5 rounded-full bg-emerald-300" />
                    {content.hero.eyebrow}
                  </span>
                  {content.hero.eyebrowFlash && (
                    <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      {content.hero.eyebrowFlash}
                    </span>
                  )}
                </div>

                <h3 className="font-serif text-2xl font-black leading-[1.08] tracking-tight sm:text-3xl">
                  {content.hero.headline}{" "}
                  <span className="mt-1 block bg-gradient-to-r from-sky-600 via-blue-600 to-cyan-500 bg-clip-text italic text-transparent dark:from-sky-300 dark:via-blue-300 dark:to-cyan-200">
                    {content.hero.headlineAccent}
                  </span>
                </h3>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/20 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-bold text-amber-900 dark:border-amber-400/25 dark:text-amber-200">
                    <span>🇪🇹</span>
                    <span>{content.hero.amharic}</span>
                  </span>
                  {content.hero.amharicCaption && (
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {content.hero.amharicCaption}
                    </span>
                  )}
                </div>

                <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {content.hero.description}
                </p>

                <div className="mt-5 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-4 py-2 text-xs font-bold text-white shadow-sm">
                    {content.hero.primaryCta}
                    <ArrowRight className="size-3.5" />
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-white px-3.5 py-2 text-xs font-bold text-sky-900 dark:border-slate-700 dark:bg-slate-900 dark:text-sky-200">
                    <BookOpen className="size-3.5 text-sky-600 dark:text-sky-400" />
                    {content.hero.secondaryCta}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/80 bg-amber-50/80 px-3 py-2 text-xs font-bold text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                    <Sparkles className="size-3.5 text-amber-600 dark:text-amber-400" />
                    {content.hero.tertiaryCta}
                    {content.hero.tertiaryBadge && (
                      <span className="rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-800 dark:text-amber-300">
                        {content.hero.tertiaryBadge}
                      </span>
                    )}
                  </span>
                </div>

                <div className="mt-4 flex flex-wrap gap-2 text-[11px]">
                  {[
                    { Icon: Landmark, color: "text-amber-600", text: content.trustStrip[0] },
                    { Icon: BadgeCheck, color: "text-blue-600", text: content.trustStrip[1] },
                    { Icon: ShieldCheck, color: "text-emerald-600", text: content.trustStrip[2] },
                  ]
                    .filter((b) => b.text.trim())
                    .map(({ Icon, color, text }, i) => (
                      <span
                        key={i}
                        className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/95 px-2.5 py-1 font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-200"
                      >
                        <Icon className={cn("size-3 shrink-0", color)} />
                        <span>{text}</span>
                      </span>
                    ))}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Announcement banner */}
      {showHero && (
        <Card className="admin-3d-card rounded-2xl bg-card">
          <CardHeader>
            <div className="flex items-start justify-between gap-4">
              <div>
                <CardTitle className="flex items-center gap-2 font-serif text-slate-900 dark:text-white">
                  <Megaphone className="size-4 text-amber-500" />
                  Site-wide announcement banner
                </CardTitle>
                <CardDescription>
                  Dismissible bar above the header on every page. Changing the message re-shows it
                  to students who dismissed the previous notice.
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-muted-foreground">
                  {content.announcement.enabled ? "Live" : "Off"}
                </span>
                <Switch
                  checked={content.announcement.enabled}
                  onCheckedChange={(v) => updateAnnouncement({ enabled: v })}
                />
              </div>
            </div>
          </CardHeader>
          <CardContent className="grid gap-4">
            <LiveField
              label="Message"
              value={content.announcement.message}
              onCommit={(v) => updateAnnouncement({ message: v })}
              multiline
              rows={2}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <LiveField
                label="Link label (optional)"
                value={content.announcement.linkLabel}
                onCommit={(v) => updateAnnouncement({ linkLabel: v })}
                placeholder="Learn more"
              />
              <LiveField
                label="Link URL (optional)"
                value={content.announcement.linkUrl}
                onCommit={(v) => updateAnnouncement({ linkUrl: v })}
                placeholder="/rewards"
              />
            </div>
          </CardContent>
        </Card>
      )}

      {/* Hero section */}
      {showHero && (
        <Card className="admin-3d-card rounded-2xl bg-card">
          <CardHeader>
            <CardTitle className="font-serif text-slate-900 dark:text-white">
              Hero section
            </CardTitle>
            <CardDescription>
              Directly drives the top headline, motto, description, and CTA buttons on `/`.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <LiveField
                label="Status pill (blue)"
                value={content.hero.eyebrow}
                onCommit={(v) => updateHero({ eyebrow: v })}
              />
              <LiveField
                label="Status pill note"
                value={content.hero.eyebrowFlash}
                onCommit={(v) => updateHero({ eyebrowFlash: v })}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <LiveField
                label="Headline line 1"
                value={content.hero.headline}
                onCommit={(v) => updateHero({ headline: v })}
              />
              <LiveField
                label="Headline accent line"
                value={content.hero.headlineAccent}
                onCommit={(v) => updateHero({ headlineAccent: v })}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <LiveField
                label="Amharic motto"
                value={content.hero.amharic}
                onCommit={(v) => updateHero({ amharic: v })}
              />
              <LiveField
                label="Motto caption"
                value={content.hero.amharicCaption}
                onCommit={(v) => updateHero({ amharicCaption: v })}
              />
            </div>
            <LiveField
              label="Description"
              value={content.hero.description}
              onCommit={(v) => updateHero({ description: v })}
              multiline
            />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <LiveField
                label="Primary button (/register)"
                value={content.hero.primaryCta}
                onCommit={(v) => updateHero({ primaryCta: v })}
              />
              <LiveField
                label="Secondary button (/library)"
                value={content.hero.secondaryCta}
                onCommit={(v) => updateHero({ secondaryCta: v })}
              />
              <LiveField
                label="Third button (/ai-study)"
                value={content.hero.tertiaryCta}
                onCommit={(v) => updateHero({ tertiaryCta: v })}
              />
              <LiveField
                label="Third button badge"
                value={content.hero.tertiaryBadge}
                onCommit={(v) => updateHero({ tertiaryBadge: v })}
                placeholder="NEW"
              />
            </div>
          </CardContent>
        </Card>
      )}

      {/* Trust strip */}
      {showHero && (
        <Card className="admin-3d-card rounded-2xl bg-card">
          <CardHeader>
            <CardTitle className="font-serif text-slate-900 dark:text-white">
              Hero trust pills
            </CardTitle>
            <CardDescription>
              The three compact trust badges shown under the hero CTA buttons on `/`.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-3">
            {content.trustStrip.map((label, i) => (
              <LiveField
                key={i}
                label={`Pill ${i + 1}`}
                value={label}
                onCommit={(v) => updateTrustStripItem(i as 0 | 1 | 2, v)}
              />
            ))}
          </CardContent>
        </Card>
      )}

      {/* University cohorts bar */}
      {showProof && (
        <Card className="admin-3d-card rounded-2xl bg-card">
          <CardHeader>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <CardTitle className="flex items-center gap-2 font-serif text-slate-900 dark:text-white">
                  <Building2 className="size-4 text-sky-600 dark:text-sky-400" />
                  University cohorts bar
                </CardTitle>
                <CardDescription>
                  The strip directly below the hero showing Ethiopian university cohort badges.
                </CardDescription>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-muted-foreground">
                    {content.cohorts.enabled ? "Visible" : "Hidden"}
                  </span>
                  <Switch
                    checked={content.cohorts.enabled}
                    onCheckedChange={(v) => updateCohorts({ enabled: v })}
                  />
                </div>
                <Button
                  size="sm"
                  className="h-9 gap-1.5 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 text-white hover:brightness-110 cursor-pointer"
                  onClick={addCohort}
                >
                  <Plus className="size-4" />
                  Add university
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <LiveField
              label="Bar heading"
              value={content.cohorts.title}
              onCommit={(v) => updateCohorts({ title: v })}
            />
            {content.cohorts.items.length === 0 ? (
              <AdminEmptyState
                icon={Building2}
                title="No universities listed"
                description="Add university cohort badges to show campus presence beneath the hero."
              />
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {content.cohorts.items.map((uni) => (
                  <div
                    key={uni.id}
                    className="rounded-xl border border-border bg-muted/20 p-3 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2 py-0.5 text-xs font-semibold">
                        <span className="size-1.5 rounded-full bg-emerald-500" />
                        {uni.short}
                        {uni.students && (
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {uni.students}
                          </span>
                        )}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7 text-red-500 hover:text-red-600"
                        aria-label={`Remove ${uni.name}`}
                        onClick={() => deleteCohort(uni.id)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-3">
                      <div className="sm:col-span-2">
                        <LiveField
                          label="Full name"
                          value={uni.name}
                          onCommit={(v) => updateCohort(uni.id, { name: v })}
                        />
                      </div>
                      <LiveField
                        label="Short code"
                        value={uni.short}
                        onCommit={(v) => updateCohort(uni.id, { short: v })}
                      />
                    </div>
                    <LiveField
                      label="Scholar count label"
                      value={uni.students}
                      onCommit={(v) => updateCohort(uni.id, { students: v })}
                      placeholder="e.g. 3.4k"
                    />
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Payout stat */}
      {showProof && (
        <Card className="admin-3d-card rounded-2xl bg-card">
          <CardHeader>
            <CardTitle className="font-serif text-slate-900 dark:text-white">
              Payout stat tile
            </CardTitle>
            <CardDescription>
              Controls the 4th card in the homepage stats bar. The first 3 tiles (MoE Textbooks,
              Chapter Mock Exams, Core Courses) are calculated live from your Library and Exams.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <LiveField
              label="Label"
              value={content.payoutStat.label}
              onCommit={(v) => updateSection("payoutStat", { label: v })}
            />
            <LiveField
              label="Value"
              value={content.payoutStat.value}
              onCommit={(v) => updateSection("payoutStat", { value: v })}
            />
            <LiveField
              label="Badge"
              value={content.payoutStat.badge}
              onCommit={(v) => updateSection("payoutStat", { badge: v })}
            />
            <LiveField
              label="Sub-text"
              value={content.payoutStat.sub}
              onCommit={(v) => updateSection("payoutStat", { sub: v })}
            />
          </CardContent>
        </Card>
      )}

      {/* How it works */}
      {showSections && (
        <Card className="admin-3d-card rounded-2xl bg-card">
          <CardHeader>
            <CardTitle className="font-serif text-slate-900 dark:text-white">
              How it works
            </CardTitle>
            <CardDescription>The three-step explainer section on `/`.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <LiveField
                label="Section title"
                value={content.howItWorks.title}
                onCommit={(v) => updateHowItWorks({ title: v })}
              />
              <LiveField
                label="Subtitle"
                value={content.howItWorks.subtitle}
                onCommit={(v) => updateHowItWorks({ subtitle: v })}
              />
            </div>
            {content.howItWorks.steps.map((step, i) => (
              <div key={i} className="grid gap-3 rounded-xl border border-border p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Step {i + 1}
                </p>
                <LiveField
                  label="Title"
                  value={step.title}
                  onCommit={(v) => updateHowStep(i as 0 | 1 | 2, { title: v })}
                />
                <LiveField
                  label="Description"
                  value={step.description}
                  onCommit={(v) => updateHowStep(i as 0 | 1 | 2, { description: v })}
                  multiline
                  rows={2}
                />
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Exit exam section */}
      {showSections && (
        <Card className="admin-3d-card rounded-2xl bg-card">
          <CardHeader>
            <CardTitle className="font-serif text-slate-900 dark:text-white">
              Exit-exam simulation section
            </CardTitle>
            <CardDescription>
              Headline, copy, action buttons, and checkmarks above and below the quick challenge on
              `/`.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <LiveField
              label="Headline"
              value={content.exitExam.headline}
              onCommit={(v) => updateSection("exitExam", { headline: v })}
            />
            <LiveField
              label="Description"
              value={content.exitExam.description}
              onCommit={(v) => updateSection("exitExam", { description: v })}
              multiline
              rows={2}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <LiveField
                label="Primary button (/exams)"
                value={content.exitExam.primaryLabel}
                onCommit={(v) => updateSection("exitExam", { primaryLabel: v })}
              />
              <LiveField
                label="Secondary button (/exams/mistakes)"
                value={content.exitExam.secondaryLabel}
                onCommit={(v) => updateSection("exitExam", { secondaryLabel: v })}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {content.exitExam.highlights.map((item, i) => (
                <LiveField
                  key={i}
                  label={`Highlight ${i + 1}`}
                  value={item}
                  onCommit={(v) => updateExitExamHighlight(i as 0 | 1 | 2 | 3, v)}
                />
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Final CTA */}
      {showSections && (
        <Card className="admin-3d-card rounded-2xl bg-card">
          <CardHeader>
            <CardTitle className="font-serif text-slate-900 dark:text-white">
              Closing call-to-action
            </CardTitle>
            <CardDescription>The banner just above the footer on `/`.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <LiveField
              label="Badge"
              value={content.finalCta.badge}
              onCommit={(v) => updateSection("finalCta", { badge: v })}
            />
            <LiveField
              label="Headline"
              value={content.finalCta.headline}
              onCommit={(v) => updateSection("finalCta", { headline: v })}
            />
            <LiveField
              label="Description"
              value={content.finalCta.description}
              onCommit={(v) => updateSection("finalCta", { description: v })}
              multiline
              rows={2}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <LiveField
                label="Primary button (/register)"
                value={content.finalCta.primaryLabel}
                onCommit={(v) => updateSection("finalCta", { primaryLabel: v })}
              />
              <LiveField
                label="Secondary button (/library)"
                value={content.finalCta.secondaryLabel}
                onCommit={(v) => updateSection("finalCta", { secondaryLabel: v })}
              />
            </div>
          </CardContent>
        </Card>
      )}

      {/* Student Reviews / Testimonials */}
      {showReviews && (
        <Card className="admin-3d-card rounded-2xl bg-card">
          <CardHeader>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <CardTitle className="font-serif text-slate-900 dark:text-white">
                  Student reviews &amp; testimonials
                </CardTitle>
                <CardDescription>
                  Replace the sample illustrations with real, consented student reviews whenever
                  ready. Leave the badge fields blank to remove the &ldquo;Sample&rdquo; label.
                </CardDescription>
              </div>
              <Button
                size="sm"
                className="h-9 gap-2 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 font-semibold text-white shadow-sm hover:brightness-110 cursor-pointer"
                onClick={addTestimonial}
              >
                <Plus className="size-4" />
                Add review
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <LiveField
                label="Section badge (blank hides)"
                value={content.testimonials.badge}
                onCommit={(v) => updateTestimonialsMeta({ badge: v })}
              />
              <LiveField
                label="Card corner badge (blank hides)"
                value={content.testimonials.cardBadge}
                onCommit={(v) => updateTestimonialsMeta({ cardBadge: v })}
              />
              <LiveField
                label="Section title"
                value={content.testimonials.title}
                onCommit={(v) => updateTestimonialsMeta({ title: v })}
              />
              <LiveField
                label="Section subtitle"
                value={content.testimonials.subtitle}
                onCommit={(v) => updateTestimonialsMeta({ subtitle: v })}
              />
            </div>

            {content.testimonials.items.length === 0 ? (
              <AdminEmptyState
                icon={MessageSquareQuote}
                title="No reviews added"
                description="Add consented student testimonials to display the reviews section on `/`."
                action={
                  <Button size="sm" onClick={addTestimonial} className="gap-1.5">
                    <Plus className="size-4" /> Add first review
                  </Button>
                }
              />
            ) : (
              <div className="space-y-3">
                {content.testimonials.items.map((rev, i) => (
                  <div key={rev.id} className="rounded-xl border border-border bg-muted/20 p-4">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
                        <span>Review {i + 1}</span>
                        <span className="inline-flex items-center gap-0.5 text-amber-500">
                          {Array.from({ length: 5 }).map((_, starIdx) => (
                            <button
                              key={starIdx}
                              type="button"
                              aria-label={`Set rating to ${starIdx + 1} stars`}
                              onClick={() => updateTestimonial(rev.id, { rating: starIdx + 1 })}
                              className="cursor-pointer p-0.5"
                            >
                              <Star
                                className={cn(
                                  "size-3.5",
                                  starIdx < rev.rating
                                    ? "fill-amber-400 text-amber-400"
                                    : "text-slate-300 dark:text-slate-600",
                                )}
                              />
                            </button>
                          ))}
                        </span>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7 text-red-500 hover:text-red-600"
                        onClick={() => setPendingDeleteReview(rev)}
                        aria-label={`Delete review from ${rev.author}`}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                    <div className="grid gap-3">
                      <LiveField
                        label="Quote"
                        value={rev.quote}
                        onCommit={(v) => updateTestimonial(rev.id, { quote: v })}
                        multiline
                        rows={2}
                      />
                      <div className="grid gap-3 sm:grid-cols-3">
                        <LiveField
                          label="Author"
                          value={rev.author}
                          onCommit={(v) => updateTestimonial(rev.id, { author: v })}
                        />
                        <LiveField
                          label="University"
                          value={rev.university}
                          onCommit={(v) => updateTestimonial(rev.id, { university: v })}
                        />
                        <LiveField
                          label="Department / Program"
                          value={rev.department}
                          onCommit={(v) => updateTestimonial(rev.id, { department: v })}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* FAQ */}
      {showFaqs && (
        <Card className="admin-3d-card rounded-2xl bg-card">
          <CardHeader>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <CardTitle className="font-serif text-slate-900 dark:text-white">
                  Frequently asked questions
                </CardTitle>
                <CardDescription>
                  Shown near the bottom of `/` and shared with `/login`.
                </CardDescription>
              </div>
              <Button
                size="sm"
                className="h-9 gap-2 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 font-semibold text-white shadow-sm hover:brightness-110 cursor-pointer"
                onClick={addFaq}
              >
                <Plus className="size-4" />
                Add question
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <LiveField
                label="Section title"
                value={content.faqSection.title}
                onCommit={(v) => updateSection("faqSection", { title: v })}
              />
              <LiveField
                label="Section subtitle"
                value={content.faqSection.subtitle}
                onCommit={(v) => updateSection("faqSection", { subtitle: v })}
              />
            </div>

            {content.faqs.length === 0 && (
              <AdminEmptyState
                icon={HelpCircle}
                title="No FAQ entries yet"
                description="Add helpful answers so freshman students know how XP, cashouts, and Mock Exams work."
                action={
                  <Button size="sm" onClick={addFaq} className="gap-1.5">
                    <Plus className="size-4" /> Add first question
                  </Button>
                }
              />
            )}
            {content.faqs.map((faq, i) => (
              <div key={faq.id} className="rounded-xl border border-border bg-muted/20 p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
                    <GripVertical className="size-3.5" />
                    Question {i + 1}
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      disabled={i === 0}
                      onClick={() => moveFaq(faq.id, "up")}
                      aria-label="Move up"
                    >
                      <MoveUp className="size-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      disabled={i === content.faqs.length - 1}
                      onClick={() => moveFaq(faq.id, "down")}
                      aria-label="Move down"
                    >
                      <MoveDown className="size-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7 text-red-500 hover:text-red-600"
                      onClick={() => setPendingDeleteFaq(faq)}
                      aria-label="Delete question"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </div>
                <div className="grid gap-3">
                  <LiveField
                    label="Question"
                    value={faq.q}
                    onCommit={(v) => updateFaq(faq.id, { q: v })}
                  />
                  <LiveField
                    label="Answer"
                    value={faq.a}
                    onCommit={(v) => updateFaq(faq.id, { a: v })}
                    multiline
                  />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <AlertDialog open={confirmReset} onOpenChange={setConfirmReset}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reset all site content?</AlertDialogTitle>
            <AlertDialogDescription>
              This replaces the hero, trust pills, announcement, university cohorts, testimonials,
              exit-exam CTA, and every FAQ entry with the original defaults. This can&apos;t be
              undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700"
              onClick={() => {
                resetToDefaults();
                setConfirmReset(false);
                toast.success("Defaults restored. Press Save changes to publish.");
              }}
            >
              Reset everything
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={!!pendingDeleteReview}
        onOpenChange={(open) => !open && setPendingDeleteReview(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this review?</AlertDialogTitle>
            <AlertDialogDescription>
              The review from &ldquo;{pendingDeleteReview?.author}&rdquo; will be removed from the
              homepage.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700"
              onClick={() => {
                if (pendingDeleteReview) {
                  deleteTestimonial(pendingDeleteReview.id);
                  toast.success("Review removed");
                }
                setPendingDeleteReview(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={!!pendingDeleteFaq}
        onOpenChange={(open) => !open && setPendingDeleteFaq(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this question?</AlertDialogTitle>
            <AlertDialogDescription>
              &ldquo;{pendingDeleteFaq?.q}&rdquo; will be removed from the homepage FAQ.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700"
              onClick={() => {
                if (pendingDeleteFaq) {
                  deleteFaq(pendingDeleteFaq.id);
                  toast.success("Question removed");
                }
                setPendingDeleteFaq(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* On <body>, so an animated parent can't pull it away from the bottom of the screen. */}
      {unsaved &&
        createPortal(
          <div
            role="region"
            aria-label="Unsaved changes"
            className="fixed inset-x-3 bottom-4 z-50 mx-auto flex max-w-xl flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-popover px-4 py-3 text-popover-foreground shadow-2xl"
          >
            <span className="text-sm font-semibold">You have unsaved changes</span>
            <span className="flex gap-2">
              <Button variant="outline" size="sm" onClick={discardAll} disabled={busy}>
                Discard
              </Button>
              <Button size="sm" className="gap-2" onClick={() => void saveAll()} disabled={busy}>
                <Save className="size-4" />
                {busy ? "Saving…" : "Save changes"}
              </Button>
            </span>
          </div>,
          document.body,
        )}
    </div>
  );
}
