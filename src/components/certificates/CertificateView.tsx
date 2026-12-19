import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Award, Check, Copy, Lock, Moon, Printer, Share2, ShieldCheck, Sun } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { CertificateTemplate } from "@/lib/certificate-data";
import { generateCertificateCode } from "@/lib/certificate-data";
import { cn } from "@/lib/utils";
import {
  CertificateArtwork,
  loadCertificateFonts,
  type CertificatePaper,
} from "@/components/certificates/CertificateArtwork";

interface CertificateViewProps {
  template: CertificateTemplate;
  studentName: string;
  university?: string;
  issueDate?: string;
  metricValue?: string | number;
  userId?: string;
  isClaimed?: boolean;
  className?: string;
}

function todayLong(): string {
  return new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}

export function CertificateView({
  template,
  studentName,
  university = "Addis Ababa University",
  issueDate,
  metricValue,
  userId = "user-s2e-01",
  isClaimed = true,
  className,
}: CertificateViewProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [paperMode, setPaperMode] = useState<CertificatePaper>(
    template.tier === "Obsidian Legendary" ? "obsidian" : "parchment",
  );
  const [verifyLabel, setVerifyLabel] = useState("Study2Earn registry");
  const [printHost, setPrintHost] = useState<HTMLElement | null>(null);
  const isObsidian = paperMode === "obsidian";
  const serialCode = useMemo(
    () => generateCertificateCode(template.id, userId),
    [template.id, userId],
  );
  const issued = issueDate || todayLong();

  useEffect(() => {
    void loadCertificateFonts();
    setVerifyLabel(`${window.location.host}/certificates`);
    setPrintHost(document.body);
  }, []);

  const handlePrint = async () => {
    await loadCertificateFonts();
    window.print();
  };

  const handleCopyCode = () => {
    navigator.clipboard.writeText(serialCode);
    setCopiedCode(true);
    toast.success("Verification ID copied!", { description: serialCode });
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleCopyCitation = () => {
    const shareUrl = `${window.location.origin}/certificates?cert=${serialCode}`;
    const cvText = `${template.title} (${template.tier}) — Issued to ${studentName || "Distinguished Scholar"} (${university}) by Study2Earn Higher Education Academic Alliance | Credential ID: ${serialCode} | Verify: ${shareUrl}`;
    navigator.clipboard.writeText(cvText);
    toast.success("CV / LinkedIn citation copied!", {
      description: `Includes title, issuer, and ID ${serialCode}`,
    });
  };

  const handleShare = () => {
    const shareUrl = `${window.location.origin}/certificates?cert=${serialCode}`;
    navigator.clipboard.writeText(shareUrl);
    if (!isClaimed) {
      toast.info("Preview link copied (Unclaimed Specimen)", {
        description: `Complete requirements and claim to activate ID: ${serialCode}`,
      });
      return;
    }
    toast.success("Verification link copied to clipboard!", {
      description: `Registry URL ready · ID: ${serialCode}`,
    });
  };

  const artwork = {
    template,
    paper: paperMode,
    studentName,
    university,
    issueDate: issued,
    metricValue,
    serialCode,
    verifyLabel,
    isClaimed,
  } as const;

  return (
    <div className="flex flex-col items-center gap-4">
      {/* ── Credential action bar ── */}
      <div className="flex w-full flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-950 px-4 py-2.5 text-white shadow-md dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold",
              isClaimed
                ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
                : "border-amber-500/30 bg-amber-500/15 text-amber-300",
            )}
          >
            {isClaimed ? (
              <>
                <ShieldCheck className="size-3.5 text-emerald-400" />
                Verified & Active
              </>
            ) : (
              <>
                <Lock className="size-3 text-amber-400" />
                Specimen Preview
              </>
            )}
          </span>

          <button
            type="button"
            onClick={handleCopyCode}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 font-mono text-xs font-bold text-amber-300 transition hover:bg-white/10"
            title="Copy Credential Verification ID"
          >
            <span>{serialCode}</span>
            {copiedCode ? (
              <Check className="size-3 text-emerald-400" />
            ) : (
              <Copy className="size-3 text-slate-400" />
            )}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="radiogroup"
            aria-label="Paper edition"
            className="inline-flex items-center rounded-xl border border-white/15 bg-white/5 p-0.5"
          >
            <button
              type="button"
              role="radio"
              aria-checked={!isObsidian}
              onClick={() => setPaperMode("parchment")}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold transition",
                !isObsidian ? "bg-amber-400 text-slate-950" : "text-slate-300 hover:text-white",
              )}
              title="Classic Parchment Edition"
            >
              <Sun className="size-3" />
              <span>Parchment</span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={isObsidian}
              onClick={() => setPaperMode("obsidian")}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold transition",
                isObsidian ? "bg-amber-400 text-slate-950" : "text-slate-300 hover:text-white",
              )}
              title="Obsidian Gold Foil Edition"
            >
              <Moon className="size-3" />
              <span>Obsidian</span>
            </button>
          </div>

          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 gap-1.5 rounded-xl border-white/15 bg-white/5 text-xs text-white hover:bg-white/15 hover:text-white"
            onClick={handleCopyCitation}
          >
            <Award className="size-3.5" />
            Copy CV Text
          </Button>

          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 gap-1.5 rounded-xl border-white/15 bg-white/5 text-xs text-white hover:bg-white/15 hover:text-white"
            onClick={handleShare}
          >
            <Share2 className="size-3.5" />
            Registry Link
          </Button>

          <Button
            type="button"
            size="sm"
            className="h-8 gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-brand-gold text-xs font-bold text-slate-950 shadow-sm hover:brightness-105"
            onClick={handlePrint}
          >
            <Printer className="size-3.5" />
            {isClaimed ? "Print / Save PDF" : "Print Specimen"}
          </Button>
        </div>
      </div>

      {/* ── The certificate (A4 landscape, scales with its container) ── */}
      <div
        className={cn(
          "w-full max-w-4xl overflow-hidden rounded-[3px] transition-shadow duration-300",
          className,
        )}
        style={{
          boxShadow:
            "0 28px 60px -18px rgba(15,23,42,0.45), 0 8px 18px -8px rgba(15,23,42,0.3), 0 0 0 1px rgba(15,23,42,0.12)",
        }}
      >
        <CertificateArtwork id="printable-certificate" {...artwork} />
      </div>
      <p className="text-center text-[11px] text-slate-500">
        Prints as a single A4 landscape page. Choose “Save as PDF” in the print window to keep a
        copy.
      </p>

      {/* Print copy: lives directly under <body> so dialogs and scroll boxes cannot clip it */}
      {printHost
        ? createPortal(
            <div id="certificate-print-root" aria-hidden="true">
              <CertificateArtwork id="certificate-print-copy" print {...artwork} />
            </div>,
            printHost,
          )
        : null}
    </div>
  );
}
