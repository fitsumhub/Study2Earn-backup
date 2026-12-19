import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  GripVertical,
  HelpCircle,
  Download,
  Layers,
  Megaphone,
  Sparkles,
  Upload,
  MoveDown,
  MoveUp,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";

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
import { useSiteContent } from "@/hooks/use-site-content";
import type { FaqEntry } from "@/lib/site-content-store";

/** A labeled input bound directly to a field, saving on blur — matches the
 * "edit in place, no separate save step" feel of the rest of the admin. */
function LiveField({
  label,
  value,
  onCommit,
  multiline,
  placeholder,
}: {
  label: string;
  value: string;
  onCommit: (next: string) => void;
  multiline?: boolean;
  placeholder?: string;
}) {
  const id = useId();
  const [draft, setDraft] = useState(value);

  // Keep the field in sync when the underlying value changes from outside
  // this input (Reset to defaults, or a reorder swapping content between rows).
  useEffect(() => {
    setDraft(value);
  }, [value]);

  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {multiline ? (
        <Textarea
          id={id}
          value={draft}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => draft !== value && onCommit(draft)}
          rows={3}
        />
      ) : (
        <Input
          id={id}
          value={draft}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => draft !== value && onCommit(draft)}
        />
      )}
    </div>
  );
}

export function SiteContentSection() {
  const {
    content,
    updateHero,
    updateTrustStripItem,
    updateAnnouncement,
    addFaq,
    updateFaq,
    deleteFaq,
    moveFaq,
    resetToDefaults,
    importContent,
    updateSection,
    updateHowItWorks,
    updateHowStep,
  } = useSiteContent();
  const fileRef = useRef<HTMLInputElement>(null);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const firstRun = useRef(true);

  // Stamp "Saved at" whenever content changes after the first render (i.e. a real edit).
  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    setSavedAt(new Date());
  }, [content]);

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
      toast.success("Site content imported");
    } catch {
      toast.error("That file is not valid site-content JSON");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };
  const [confirmReset, setConfirmReset] = useState(false);
  const [pendingDeleteFaq, setPendingDeleteFaq] = useState<FaqEntry | null>(null);
  const [sectionTab, setSectionTab] = useState<"all" | "hero" | "sections" | "faqs">("all");
  const showHeroGroup = sectionTab === "all" || sectionTab === "hero";
  const showSectionsGroup = sectionTab === "all" || sectionTab === "sections";
  const showFaqsGroup = sectionTab === "all" || sectionTab === "faqs";

  return (
    <div className="space-y-6">
      <AdminSectionBanner
        variant="navy"
        eyebrow="Homepage Copy & Copywriting"
        eyebrowIcon={Megaphone}
        title="Public Site Content"
        description="Edit what visitors see on the public homepage — every change auto-saves when you leave a field."
        badges={
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-400/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-200">
            <CheckCircle2 className="size-3" />
            {savedAt
              ? `Saved ${savedAt.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit" })}`
              : "Auto-saves on blur"}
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

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <AdminKpiCard
          label="Announcement"
          value={content.announcement.enabled ? "Live" : "Off"}
          sub={content.announcement.enabled ? "Visible across all pages" : "Currently hidden"}
          icon={Megaphone}
          accent={content.announcement.enabled ? "emerald" : "amber"}
        />
        <AdminKpiCard
          label="Trust badges"
          value={content.trustStrip.length}
          sub="Under hero CTAs"
          icon={Sparkles}
          accent="blue"
        />
        <AdminKpiCard
          label="Explainer steps"
          value={content.howItWorks.steps.length}
          sub="How Study2Earn works"
          icon={Layers}
          accent="violet"
        />
        <AdminKpiCard
          label="FAQ entries"
          value={content.faqs.length}
          sub="Homepage Q&A items"
          icon={HelpCircle}
          accent="emerald"
        />
      </div>

      <AdminSegmentedControl
        value={sectionTab}
        onChange={setSectionTab}
        options={[
          { key: "all", label: "All Sections" },
          { key: "hero", label: "Hero & Banner" },
          { key: "sections", label: "Steps & CTAs" },
          { key: "faqs", label: "FAQs", count: content.faqs.length },
        ]}
      />

      {/* Live preview — updates as you edit, so you see the homepage result without leaving admin */}
      {showHeroGroup && (
        <Card className="admin-3d-card overflow-hidden rounded-2xl bg-card">
          <CardHeader className="pb-2">
            <CardTitle className="font-serif text-slate-900 dark:text-white">
              Live preview
            </CardTitle>
            <CardDescription>How the homepage top section reads right now.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="rounded-xl border border-border bg-gradient-to-br from-[#0e1d38] via-[#13294e] to-[#173363] p-5 text-white">
              {content.announcement.enabled && (
                <div className="mb-4 rounded-lg bg-amber-400/15 px-3 py-1.5 text-xs text-amber-100">
                  {content.announcement.message}{" "}
                  <span className="font-semibold underline">{content.announcement.linkLabel}</span>
                </div>
              )}
              <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">
                {content.hero.eyebrow} · {content.hero.eyebrowFlash}
              </p>
              <h3 className="mt-2 font-serif text-2xl font-bold sm:text-3xl">
                {content.hero.headline}{" "}
                <span className="text-amber-300">{content.hero.headlineAccent}</span>
              </h3>
              <p className="mt-1 text-sm text-sky-100">{content.hero.amharic}</p>
              <p className="mt-2 max-w-2xl text-sm text-slate-300">{content.hero.description}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <span className="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold">
                  {content.hero.primaryCta}
                </span>
                <span className="rounded-lg border border-white/25 px-3 py-1.5 text-xs font-semibold">
                  {content.hero.secondaryCta}
                </span>
              </div>
              <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-300">
                {content.trustStrip.map((t, i) => (
                  <span key={i}>✓ {t}</span>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Hero */}
      {showHeroGroup && (
        <Card className="admin-3d-card bg-card rounded-2xl">
          <CardHeader>
            <CardTitle className="font-serif text-slate-900 dark:text-white">
              Hero section
            </CardTitle>
            <CardDescription>
              The first thing visitors see at the top of the homepage.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <LiveField
                label="Eyebrow badge"
                value={content.hero.eyebrow}
                onCommit={(v) => updateHero({ eyebrow: v })}
              />
              <LiveField
                label="Eyebrow badge (flash)"
                value={content.hero.eyebrowFlash}
                onCommit={(v) => updateHero({ eyebrowFlash: v })}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <LiveField
                label="Headline"
                value={content.hero.headline}
                onCommit={(v) => updateHero({ headline: v })}
              />
              <LiveField
                label="Headline accent (gold line)"
                value={content.hero.headlineAccent}
                onCommit={(v) => updateHero({ headlineAccent: v })}
              />
            </div>
            <LiveField
              label="Amharic subtitle"
              value={content.hero.amharic}
              onCommit={(v) => updateHero({ amharic: v })}
            />
            <LiveField
              label="Description"
              value={content.hero.description}
              onCommit={(v) => updateHero({ description: v })}
              multiline
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <LiveField
                label="Primary button label"
                value={content.hero.primaryCta}
                onCommit={(v) => updateHero({ primaryCta: v })}
              />
              <LiveField
                label="Secondary button label"
                value={content.hero.secondaryCta}
                onCommit={(v) => updateHero({ secondaryCta: v })}
              />
            </div>
          </CardContent>
        </Card>
      )}

      {/* Payout stat */}
      {showSectionsGroup && (
        <Card className="admin-3d-card bg-card rounded-2xl">
          <CardHeader>
            <CardTitle className="font-serif text-slate-900 dark:text-white">
              Payout stat tile
            </CardTitle>
            <CardDescription>
              The &ldquo;paid to students&rdquo; tile in the homepage stats bar. Keep it truthful.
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
      {showSectionsGroup && (
        <Card className="admin-3d-card bg-card rounded-2xl">
          <CardHeader>
            <CardTitle className="font-serif text-slate-900 dark:text-white">
              How it works
            </CardTitle>
            <CardDescription>The three-step explainer section.</CardDescription>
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
                />
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Exit exam CTA */}
      {showSectionsGroup && (
        <Card className="admin-3d-card bg-card rounded-2xl">
          <CardHeader>
            <CardTitle className="font-serif text-slate-900 dark:text-white">
              Exit-exam section
            </CardTitle>
            <CardDescription>Headline and text above the mock-exam challenge.</CardDescription>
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
            />
          </CardContent>
        </Card>
      )}

      {/* Final CTA */}
      {showSectionsGroup && (
        <Card className="admin-3d-card bg-card rounded-2xl">
          <CardHeader>
            <CardTitle className="font-serif text-slate-900 dark:text-white">
              Closing call-to-action
            </CardTitle>
            <CardDescription>The banner just above the footer.</CardDescription>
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
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <LiveField
                label="Primary button"
                value={content.finalCta.primaryLabel}
                onCommit={(v) => updateSection("finalCta", { primaryLabel: v })}
              />
              <LiveField
                label="Secondary button"
                value={content.finalCta.secondaryLabel}
                onCommit={(v) => updateSection("finalCta", { secondaryLabel: v })}
              />
            </div>
          </CardContent>
        </Card>
      )}

      {/* Trust strip */}
      {showHeroGroup && (
        <Card className="admin-3d-card bg-card rounded-2xl">
          <CardHeader>
            <CardTitle className="font-serif text-slate-900 dark:text-white">Trust strip</CardTitle>
            <CardDescription>
              The three small badges under the hero buttons (students / pass rate / free).
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-3">
            {content.trustStrip.map((label, i) => (
              <LiveField
                key={i}
                label={`Badge ${i + 1}`}
                value={label}
                onCommit={(v) => updateTrustStripItem(i as 0 | 1 | 2, v)}
              />
            ))}
          </CardContent>
        </Card>
      )}

      {/* Announcement banner */}
      {showHeroGroup && (
        <Card className="admin-3d-card bg-card rounded-2xl">
          <CardHeader>
            <div className="flex items-start justify-between gap-4">
              <div>
                <CardTitle className="font-serif text-slate-900 dark:text-white flex items-center gap-2">
                  <Megaphone className="size-4 text-amber-500" />
                  Announcement banner
                </CardTitle>
                <CardDescription>
                  A dismissible bar shown above the nav on every page across the whole site.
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
            {content.announcement.enabled && content.announcement.message && (
              <div className="rounded-xl border border-[#1E355E] bg-gradient-to-r from-[#0e1d38] to-[#173363] px-4 py-3 text-center text-sm text-white">
                <span className="inline-flex items-center gap-2">
                  <span className="size-2 rounded-full bg-amber-400" />
                  <span>{content.announcement.message}</span>
                  {content.announcement.linkLabel && (
                    <span className="inline-flex items-center gap-1 font-bold text-amber-300">
                      {content.announcement.linkLabel}
                      <ArrowRight className="size-3.5" />
                    </span>
                  )}
                </span>
                <p className="mt-1 text-[10px] uppercase tracking-wide text-slate-300">
                  Live preview — students who already dismissed the previous message will see this
                  one again
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* FAQ */}
      {showFaqsGroup && (
        <Card className="admin-3d-card bg-card rounded-2xl">
          <CardHeader>
            <div className="flex items-start justify-between gap-4">
              <div>
                <CardTitle className="font-serif text-slate-900 dark:text-white">
                  Frequently asked questions
                </CardTitle>
                <CardDescription>Shown near the bottom of the homepage.</CardDescription>
              </div>
              <Button
                size="sm"
                className="h-9 gap-2 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 hover:brightness-110 text-white font-semibold shadow-sm cursor-pointer"
                onClick={addFaq}
              >
                <Plus className="size-4" />
                Add question
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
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
              This replaces the hero, trust strip, announcement, and every FAQ entry with the
              original defaults. This can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700"
              onClick={() => {
                resetToDefaults();
                setConfirmReset(false);
                toast.success("Site content reset to defaults");
              }}
            >
              Reset everything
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
              "{pendingDeleteFaq?.q}" will be removed from the homepage FAQ.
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
    </div>
  );
}
