import { toast } from "sonner";
import { neutralCertificate } from "@/lib/certificate-claims";
import { useEffect, useState } from "react";
import { Award, Check, FileCheck, Sparkles, X } from "lucide-react";
import { cn } from "@/lib/utils";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { CertificateCategory, CertificateTier } from "@/lib/certificate-data";
import type { ManagedCertificate } from "@/lib/certificate-store";

const TIERS: CertificateTier[] = [
  "Gold Honor",
  "Emerald Master",
  "Imperial Amethyst",
  "National Distinction",
  "Obsidian Legendary",
];

const CATEGORIES: { id: CertificateCategory; label: string }[] = [
  { id: "study-time", label: "Study Time & Focus" },
  { id: "questions-solved", label: "Examination Mastery" },
  { id: "curriculum-mastery", label: "Curriculum Laureate" },
  { id: "national-entrance", label: "National Exam Distinction" },
  { id: "streak-discipline", label: "Discipline & Streak" },
  { id: "applied-finance", label: "Applied Economics & Finance" },
];

type RequirementType =
  | "study-seconds"
  | "questions-count"
  | "courses-completed"
  | "entrance-exam"
  | "streak-xp";

const REQUIREMENT_TYPES: { id: RequirementType; label: string; defaultUnit: string }[] = [
  { id: "study-seconds", label: "Study Reading Seconds", defaultUnit: "Hours" },
  { id: "questions-count", label: "Exam Questions Solved", defaultUnit: "Questions" },
  { id: "courses-completed", label: "Chapters Mastered", defaultUnit: "Chapters" },
  { id: "entrance-exam", label: "High-Distinction Exams (≥80%)", defaultUnit: "Exams" },
  { id: "streak-xp", label: "XP & Study Consistency", defaultUnit: "XP" },
];

interface CertificateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  certificate: ManagedCertificate | null;
  onSave: (cert: ManagedCertificate) => void;
}

export function CertificateDialog({
  open,
  onOpenChange,
  certificate,
  onSave,
}: CertificateDialogProps) {
  const isEditing = !!certificate;

  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [category, setCategory] = useState<CertificateCategory>("study-time");
  const [tier, setTier] = useState<CertificateTier>("Gold Honor");
  const [active, setActive] = useState(true);
  const [reqType, setReqType] = useState<RequirementType>("questions-count");
  const [rewardXp, setRewardXp] = useState("200");
  const [target, setTarget] = useState("50");
  const [unit, setUnit] = useState("Questions");
  const [reqLabel, setReqLabel] = useState("");
  const [citation, setCitation] = useState("");
  const [sealText, setSealText] = useState("");
  const [sig1Name, setSig1Name] = useState("Dr. Worku Alemayehu");
  const [sig1Title, setSig1Title] = useState("Directorate of Higher Education Standards");
  const [sig2Name, setSig2Name] = useState("Dean K. Tilahun");
  const [sig2Title, setSig2Title] = useState("Academic Registrar, Study2Earn");

  useEffect(() => {
    if (certificate) {
      setTitle(certificate.title);
      setSubtitle(certificate.subtitle);
      setCategory(certificate.category);
      setTier(certificate.tier);
      setActive(certificate.active !== false);
      setReqType(certificate.requirement.type);
      setRewardXp(String(certificate.rewardXp ?? 200));
      setTarget(String(certificate.requirement.target));
      setUnit(certificate.requirement.unit);
      setReqLabel(certificate.requirement.label);
      setCitation(certificate.citation);
      setSealText(certificate.sealText);
      setSig1Name(certificate.signatory1.name);
      setSig1Title(certificate.signatory1.title);
      setSig2Name(certificate.signatory2.name);
      setSig2Title(certificate.signatory2.title);
    } else {
      setTitle("");
      setSubtitle("");
      setCategory("study-time");
      setTier("Gold Honor");
      setActive(true);
      setReqType("questions-count");
      setRewardXp("200");
      setTarget("50");
      setUnit("Questions");
      setReqLabel("50+ Exam Questions Solved");
      setCitation(
        "Conferred in distinguished recognition of academic dedication and curriculum study on Study2Earn.",
      );
      setSealText("ACADEMIC MERIT · SCHOLAR SEAL");
      setSig1Name("Dr. Worku Alemayehu");
      setSig1Title("Directorate of Higher Education Standards");
      setSig2Name("Dean K. Tilahun");
      setSig2Title("Academic Registrar, Study2Earn");
    }
  }, [certificate, open]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const catObj = CATEGORIES.find((c) => c.id === category);
    const parsedTarget = Math.max(1, parseInt(target, 10) || 50);
    const parsedLabel = reqLabel.trim() || `${parsedTarget} ${unit}`;

    const updated: ManagedCertificate = {
      id: certificate?.id || `cert-custom-${Date.now()}`,
      title: title.trim(),
      subtitle: subtitle.trim() || "Certificate of Achievement",
      category,
      categoryLabel: catObj?.label || "Academic Achievement",
      tier,
      active,
      rewardXp: Math.max(0, parseInt(rewardXp, 10) || 150),
      themeColor: certificate?.themeColor || {
        primary: "#0f244a",
        accent: "#f59e0b",
        border: "#d97706",
        gradient: "from-[#08152e] via-[#0f2854] to-[#0a1835]",
        lightBg: "bg-amber-50/60",
      },
      citation: citation.trim(),
      requirement: {
        type: reqType,
        target: parsedTarget,
        label: parsedLabel,
        unit: unit.trim() || "Units",
      },
      criteria: certificate?.criteria
        ? certificate.criteria.map((c, idx) =>
            idx === 0 ? { ...c, target: parsedTarget, label: parsedLabel } : c,
          )
        : undefined,
      skills: certificate?.skills,
      sealText: sealText.trim() || "STUDY2EARN · ACHIEVEMENT",
      signatory1: {
        name: sig1Name.trim(),
        title: sig1Title.trim(),
      },
      signatory2: {
        name: sig2Name.trim(),
        title: sig2Title.trim(),
      },
    };

    // Certificates may only speak for Study2Earn, so other bodies and officials are replaced.
    const saved = { ...updated, ...neutralCertificate(updated) };
    if (JSON.stringify(saved) !== JSON.stringify(updated))
      toast.info("Some wording was changed", {
        description:
          "Certificates can't name a ministry, university or official. Study2Earn signs them.",
      });
    onSave(saved);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="flex size-9 items-center justify-center rounded-xl bg-brand-navy text-brand-gold">
              <Award className="size-5" />
            </div>
            <div>
              <DialogTitle className="font-serif text-lg font-bold text-brand-navy">
                {isEditing ? "Edit Certificate Configuration" : "Create New Certificate"}
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Set achievement milestones, issuing criteria, and signature credentials.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          {/* Active Status Switch Card */}
          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
            <div>
              <div className="flex items-center gap-2">
                <Label htmlFor="cert-active" className="font-bold text-sm text-brand-navy">
                  Certificate Issuance Active
                </Label>
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[10px] font-bold uppercase",
                    active ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-600",
                  )}
                >
                  {active ? "Live / Issuing" : "Paused"}
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                When enabled, students can see and claim this credential on /rewards.
              </p>
            </div>
            <Switch id="cert-active" checked={active} onCheckedChange={setActive} />
          </div>

          {/* Title & Subtitle */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="cert-title" className="text-xs font-semibold">
                Certificate Title *
              </Label>
              <Input
                id="cert-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Grand Master of Problem Solving"
                required
                className="text-sm font-semibold"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="cert-sub" className="text-xs font-semibold">
                Subtitle / Field of Honor
              </Label>
              <Input
                id="cert-sub"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="e.g. Excellence in Examination Accuracy"
                className="text-sm"
              />
            </div>
          </div>

          {/* Tier & Category */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Honor Tier</Label>
              <Select value={tier} onValueChange={(v) => setTier(v as CertificateTier)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TIERS.map((t) => (
                    <SelectItem key={t} value={t}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Category Domain</Label>
              <Select value={category} onValueChange={(v) => setCategory(v as CertificateCategory)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Requirement Target & Label */}
          <div className="rounded-xl border border-slate-200/90 bg-white p-3.5 space-y-3">
            <p className="font-semibold text-xs text-brand-navy uppercase tracking-wider">
              Achievement Thresholds &amp; Honor Bonus
            </p>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Primary Requirement Type</Label>
                <Select
                  value={reqType}
                  onValueChange={(v) => {
                    const nextType = v as RequirementType;
                    setReqType(nextType);
                    const meta = REQUIREMENT_TYPES.find((r) => r.id === nextType);
                    if (meta && !isEditing) {
                      setUnit(meta.defaultUnit);
                    }
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {REQUIREMENT_TYPES.map((rt) => (
                      <SelectItem key={rt.id} value={rt.id}>
                        {rt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="cert-xp" className="text-xs font-semibold">
                  Claim Bonus XP
                </Label>
                <Input
                  id="cert-xp"
                  type="number"
                  value={rewardXp}
                  onChange={(e) => setRewardXp(e.target.value)}
                  min={0}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="cert-target" className="text-xs font-semibold">
                  Target Numerical Value
                </Label>
                <Input
                  id="cert-target"
                  type="number"
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                  min={1}
                  required
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="cert-unit" className="text-xs font-semibold">
                  Unit Name
                </Label>
                <Input
                  id="cert-unit"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="e.g. Hours, Questions, Chapters"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="cert-reqlabel" className="text-xs font-semibold">
                  Display Requirement Badge
                </Label>
                <Input
                  id="cert-reqlabel"
                  value={reqLabel}
                  onChange={(e) => setReqLabel(e.target.value)}
                  placeholder="e.g. 50+ Questions Solved"
                />
              </div>
            </div>
          </div>

          {/* Citation Body */}
          <div className="space-y-1">
            <Label htmlFor="cert-citation" className="text-xs font-semibold">
              Citation text (printed on the certificate)
            </Label>
            <Textarea
              id="cert-citation"
              rows={3}
              value={citation}
              onChange={(e) => setCitation(e.target.value)}
              className="text-xs text-slate-800"
            />
          </div>

          {/* Signatories */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1 rounded-xl border border-slate-200 p-3">
              <p className="text-[11px] font-bold text-slate-500 uppercase">Primary Signatory</p>
              <Input
                value={sig1Name}
                onChange={(e) => setSig1Name(e.target.value)}
                placeholder="Name"
                className="text-xs"
              />
              <Input
                value={sig1Title}
                onChange={(e) => setSig1Title(e.target.value)}
                placeholder="Title"
                className="text-xs text-slate-500"
              />
            </div>

            <div className="space-y-1 rounded-xl border border-slate-200 p-3">
              <p className="text-[11px] font-bold text-slate-500 uppercase">Secondary Signatory</p>
              <Input
                value={sig2Name}
                onChange={(e) => setSig2Name(e.target.value)}
                placeholder="Name"
                className="text-xs"
              />
              <Input
                value={sig2Title}
                onChange={(e) => setSig2Title(e.target.value)}
                placeholder="Title"
                className="text-xs text-slate-500"
              />
            </div>
          </div>

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" className="bg-brand-navy font-bold">
              {isEditing ? "Save Changes" : "Create Certificate"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
