import { useState, useMemo, useEffect, type FormEvent, type MouseEvent } from "react";
import { Award, Lock } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { CertificateCard } from "@/components/certificates/CertificateCard";
import { CertificateDetailDialog } from "@/components/certificates/CertificateDetailDialog";
import { CertificateFilters } from "@/components/certificates/CertificateFilters";
import { CertificateSignals } from "@/components/certificates/CertificateSignals";
import { CertificatesHero } from "@/components/certificates/CertificatesHero";
import {
  formatIssueDate,
  useCertificateStage,
  type FilterKey,
  type ModalTab,
  type SortKey,
} from "@/components/certificates/certificate-ui";
import { type CertificateTemplate, generateCertificateCode } from "@/lib/certificate-data";
import { type EvaluatedCertificate } from "@/lib/certificate-evaluation";
import { useEvaluatedCertificates } from "@/hooks/use-certificates-catalog";
import { getCertificateIssueDate } from "@/lib/certificate-store";
import { useAuth } from "@/hooks/use-auth";

export function CertificatesSection({
  onNavigateToExams,
  initialCertCode,
}: {
  onNavigateToExams?: () => void;
  initialCertCode?: string;
}) {
  const { updateProfile } = useAuth();
  const {
    user,
    globalEnabled,
    evaluatedCertificates,
    claim,
    isClaimed,
    metrics,
    summary,
    streakInfo,
    total,
    claimedCount,
    readyToClaimCount,
  } = useEvaluatedCertificates();
  const { verifyLabel } = useCertificateStage();

  const [filterKey, setFilterKey] = useState<FilterKey>("all");
  const [sortKey, setSortKey] = useState<SortKey>("closest");
  const [searchQuery, setSearchQuery] = useState("");
  const [verifyCodeInput, setVerifyCodeInput] = useState("");
  const [selectedCertId, setSelectedCertId] = useState<string | null>(null);
  const [modalTab, setModalTab] = useState<ModalTab>("requirements");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [customName, setCustomName] = useState(user?.name || "Distinguished Scholar");
  const [customUniversity, setCustomUniversity] = useState(
    user?.university || "Addis Ababa University",
  );

  // Sync default name/university when auth loads
  useEffect(() => {
    if (user?.name && customName === "Distinguished Scholar") {
      setCustomName(user.name);
    }
    if (user?.university && customUniversity === "Addis Ababa University") {
      setCustomUniversity(user.university);
    }
  }, [user?.name, user?.university]);

  // Open certificate when navigated via ?cert=S2E-ETH-...
  useEffect(() => {
    if (!initialCertCode) return;
    const match = evaluatedCertificates.find((item) => {
      const code = generateCertificateCode(item.template.id, user?.id || "user-s2e-01");
      return (
        code.toLowerCase() === initialCertCode.toLowerCase() ||
        initialCertCode.toLowerCase().includes(item.template.id.toLowerCase())
      );
    });
    if (match) {
      setSelectedCertId((prev) => (prev === match.template.id ? prev : match.template.id));
      setModalTab("diploma");
    }
  }, [initialCertCode, evaluatedCertificates, user?.id]);

  const selectedEval = useMemo(
    () => evaluatedCertificates.find((c) => c.template.id === selectedCertId) ?? null,
    [evaluatedCertificates, selectedCertId],
  );

  const overallReadinessPct = useMemo(() => {
    if (evaluatedCertificates.length === 0) return 0;
    const sum = evaluatedCertificates.reduce((acc, item) => acc + item.percent, 0);
    return Math.round(sum / evaluatedCertificates.length);
  }, [evaluatedCertificates]);

  const closestToUnlock = useMemo(() => {
    const candidates = evaluatedCertificates.filter((c) => !c.claimed);
    if (candidates.length === 0) return null;
    return [...candidates].sort((a, b) => b.percent - a.percent)[0];
  }, [evaluatedCertificates]);

  // The hero specimen: what the student is working toward, or the first credential once all are claimed.
  const featured = closestToUnlock ?? evaluatedCertificates[0] ?? null;
  const backdrop = useMemo(() => {
    if (!featured) return null;
    const others = evaluatedCertificates.filter((c) => c.template.id !== featured.template.id);
    if (others.length === 0) return null;
    return [...others].sort(
      (a, b) => Number(a.claimed) - Number(b.claimed) || b.percent - a.percent,
    )[0];
  }, [evaluatedCertificates, featured]);

  const totalAvailableXp = useMemo(
    () =>
      evaluatedCertificates
        .filter((c) => !c.claimed)
        .reduce((sum, c) => sum + (c.template.rewardXp || 0), 0),
    [evaluatedCertificates],
  );

  const inProgressCount = Math.max(0, total - claimedCount - readyToClaimCount);

  // Claim dates are only stored for credentials claimed after dates were tracked.
  const issueDates = useMemo(() => {
    const map: Record<string, string | undefined> = {};
    for (const item of evaluatedCertificates) {
      if (item.claimed) {
        map[item.template.id] = formatIssueDate(
          getCertificateIssueDate(item.template.id, user?.id),
        );
      }
    }
    return map;
  }, [evaluatedCertificates, user?.id]);

  const serialFor = (certId: string) => generateCertificateCode(certId, user?.id || "user-s2e-01");

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = evaluatedCertificates.filter((item) => {
      const { template, unlocked, claimed, criteria } = item;

      if (filterKey === "claimed" && !claimed) return false;
      if (filterKey === "ready" && !(unlocked && !claimed)) return false;
      if (filterKey === "in-progress" && (unlocked || claimed)) return false;
      if (
        filterKey !== "all" &&
        filterKey !== "claimed" &&
        filterKey !== "ready" &&
        filterKey !== "in-progress" &&
        template.category !== filterKey
      ) {
        return false;
      }

      if (!q) return true;
      const hay = [
        template.title,
        template.subtitle,
        template.categoryLabel,
        template.tier,
        ...(template.skills ?? []),
        ...criteria.map((c) => c.label),
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });

    if (sortKey === "default") return filtered;

    return [...filtered].sort((a, b) => {
      if (sortKey === "xp") {
        return (b.template.rewardXp || 0) - (a.template.rewardXp || 0);
      }
      // "closest": Ready-to-claim first, then highest progress %, then claimed
      const rank = (item: EvaluatedCertificate) =>
        item.unlocked && !item.claimed ? 2 : !item.claimed ? 1 : 0;
      const rankDiff = rank(b) - rank(a);
      if (rankDiff !== 0) return rankDiff;
      return b.percent - a.percent;
    });
  }, [evaluatedCertificates, filterKey, sortKey, searchQuery]);

  const openModal = (item: EvaluatedCertificate, tab?: ModalTab) => {
    setSelectedCertId(item.template.id);
    if (tab) {
      setModalTab(tab);
    } else {
      setModalTab(item.claimed || item.unlocked ? "diploma" : "requirements");
    }
  };

  const handleClaim = (e: MouseEvent, cert: CertificateTemplate, unlocked: boolean) => {
    e.stopPropagation();
    if (!unlocked) {
      toast.error("Requirements not complete yet", {
        description: "Complete all listed requirements to unlock and claim this credential.",
      });
      return;
    }
    if (isClaimed(cert.id)) {
      toast.info("Certificate already claimed!", {
        description: "You have already claimed this academic credential.",
      });
      return;
    }
    const bonusXp = cert.rewardXp || 150;
    const success = claim(cert.id);
    if (success) {
      if (user) {
        updateProfile({ xp: (user.xp || 0) + bonusXp });
      }
      toast.success(`Certificate Claimed! +${bonusXp} XP Added!`, {
        description: `Accreditation Code: ${serialFor(cert.id)}`,
      });
    }
  };

  const handleCopyCode = (e: MouseEvent, certId: string) => {
    e.stopPropagation();
    const code = serialFor(certId);
    navigator.clipboard.writeText(code);
    setCopiedId(certId);
    toast.success("Verification ID copied!", { description: code });
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleVerifyLookup = (e: FormEvent) => {
    e.preventDefault();
    const raw = verifyCodeInput.trim().toLowerCase();
    if (!raw) return;
    const match = evaluatedCertificates.find((item) => {
      const code = serialFor(item.template.id);
      return code.toLowerCase() === raw || item.template.id.toLowerCase() === raw;
    });
    if (!match) {
      toast.error("Credential code not found", {
        description: "Double-check the S2E-ETH-XXXX-XXXX code on your certificate.",
      });
      return;
    }
    openModal(match, "diploma");
    if (match.claimed) {
      toast.success("Verified Credential Found", {
        description: `${match.template.title} is active and verified.`,
      });
    } else {
      toast.info("Credential Matched (Unclaimed Specimen)", {
        description: `${match.metCount}/${match.totalCriteria} requirements met.`,
      });
    }
  };

  if (!globalEnabled) {
    return (
      <div className="rounded-3xl border border-amber-200/80 dark:border-amber-800/50 bg-gradient-to-br from-amber-50 via-white to-orange-50/30 dark:from-slate-900 dark:via-slate-900 dark:to-amber-950/20 p-10 text-center space-y-4 shadow-sm animate-in fade-in-0 duration-300">
        <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300">
          <Lock className="size-7" />
        </div>
        <div className="space-y-1">
          <h3 className="font-serif text-xl font-bold text-brand-navy dark:text-white">
            Academic Certificates Temporarily Paused
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-lg mx-auto leading-relaxed">
            The credential issuance system is currently undergoing administrative curriculum
            auditing. Your study hours, exam scores, and chapter masteries are still being actively
            logged in the background.
          </p>
        </div>
        <div className="pt-2">
          <Button
            type="button"
            className="bg-brand-navy text-white font-bold text-xs"
            onClick={onNavigateToExams}
          >
            Practice Exams in the Meantime
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="@container space-y-7 animate-in fade-in-0 duration-300">
      <CertificatesHero
        overallPct={overallReadinessPct}
        claimedCount={claimedCount}
        total={total}
        readyCount={readyToClaimCount}
        availableXp={totalAvailableXp}
        closest={closestToUnlock}
        featured={featured}
        backdrop={backdrop}
        studentName={customName}
        university={customUniversity}
        verifyLabel={verifyLabel}
        serialFor={serialFor}
        issueDateFor={(certId) => issueDates[certId]}
        verifyValue={verifyCodeInput}
        onVerifyChange={setVerifyCodeInput}
        onVerifySubmit={handleVerifyLookup}
        onOpen={openModal}
        onFilter={setFilterKey}
      />

      <CertificateSignals
        evaluated={evaluatedCertificates}
        summary={summary}
        metrics={metrics}
        activeDays={streakInfo.activeDays}
      />

      <CertificateFilters
        searchQuery={searchQuery}
        onSearch={setSearchQuery}
        sortKey={sortKey}
        onSort={setSortKey}
        filterKey={filterKey}
        onFilter={setFilterKey}
        shown={filteredList.length}
        total={total}
        readyCount={readyToClaimCount}
        claimedCount={claimedCount}
        inProgressCount={inProgressCount}
      />

      {filteredList.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-12 text-center space-y-3">
          <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500">
            <Award className="size-6" />
          </div>
          <h3 className="font-serif text-lg font-bold text-slate-800 dark:text-white">
            No matching certificates
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
            Try clearing your search term or switching back to all academic credentials.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setFilterKey("all");
              setSearchQuery("");
            }}
          >
            Reset Filters
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 @2xl:grid-cols-2 @5xl:grid-cols-3">
          {filteredList.map((item: EvaluatedCertificate, index) => (
            <CertificateCard
              key={item.template.id}
              item={item}
              index={index}
              serialCode={serialFor(item.template.id)}
              studentName={customName}
              university={customUniversity}
              issueDate={issueDates[item.template.id]}
              verifyLabel={verifyLabel}
              copied={copiedId === item.template.id}
              onOpen={(tab) => openModal(item, tab)}
              onClaim={(e) => handleClaim(e, item.template, item.unlocked)}
              onCopy={(e) => handleCopyCode(e, item.template.id)}
            />
          ))}
        </div>
      )}

      <CertificateDetailDialog
        item={selectedEval}
        tab={modalTab}
        onTabChange={setModalTab}
        onClose={() => setSelectedCertId(null)}
        onClaim={(e) => {
          if (selectedEval) handleClaim(e, selectedEval.template, selectedEval.unlocked);
        }}
        studentName={customName}
        university={customUniversity}
        onStudentNameChange={setCustomName}
        onUniversityChange={setCustomUniversity}
        userId={user?.id}
        issueDate={selectedEval ? issueDates[selectedEval.template.id] : undefined}
      />
    </div>
  );
}
