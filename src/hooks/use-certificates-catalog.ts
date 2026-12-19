import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  CERTIFICATE_TEMPLATES,
} from "@/lib/certificate-data";
import {
  calcStudyStreakAndDays,
  deriveStudyMetricsSummary,
  evaluateCertificate,
  type CertificateMetricsInput,
  type EvaluatedCertificate,
} from "@/lib/certificate-evaluation";
import { examCourses } from "@/lib/exam-data";
import { getReadingActiveDays } from "@/lib/reading-time-store";
import { useAuth } from "@/hooks/use-auth";
import { useExamProgress } from "@/hooks/use-exam-progress";
import { useReadingTime } from "@/hooks/use-reading-time";
import { useWallet } from "@/hooks/use-wallet";
import {
  deleteCertificate,
  readCertificatesCatalog,
  readCertificatesGlobalEnabled,
  readClaimedCertificates,
  claimCertificate,
  isCertificateClaimed,
  resetCertificatesCatalog,
  saveCertificate,
  setCertificatesGlobalEnabled,
  subscribeCertificatesCatalog,
  toggleCertificateActive,
  type ManagedCertificate,
} from "@/lib/certificate-store";

const defaultFallback: ManagedCertificate[] = CERTIFICATE_TEMPLATES.map((c) => ({
  ...c,
  active: true,
}));

let cachedCertificates: ManagedCertificate[] = defaultFallback;
let cachedGlobalEnabled = true;

function refreshCertificatesCache() {
  cachedCertificates = readCertificatesCatalog();
  cachedGlobalEnabled = readCertificatesGlobalEnabled();
}

function subscribe(callback: () => void) {
  refreshCertificatesCache();
  return subscribeCertificatesCatalog(() => {
    refreshCertificatesCache();
    callback();
  });
}

function getCatalogSnapshot(): ManagedCertificate[] {
  return cachedCertificates;
}

function getEnabledSnapshot(): boolean {
  return cachedGlobalEnabled;
}

function getServerCatalogSnapshot(): ManagedCertificate[] {
  return defaultFallback;
}

function getServerEnabledSnapshot(): boolean {
  return true;
}

/**
 * Reactive hook to observe and manipulate the Certificates catalog and feature toggles.
 * Any admin action (ON/OFF switch, target update, creation, deletion) automatically
 * re-renders all admin components and student views across the platform.
 */
export function useCertificatesCatalog() {
  const certificates = useSyncExternalStore(
    subscribe,
    getCatalogSnapshot,
    getServerCatalogSnapshot,
  );
  const globalEnabled = useSyncExternalStore(
    subscribe,
    getEnabledSnapshot,
    getServerEnabledSnapshot,
  );

  const activeCertificates = useMemo(
    () => certificates.filter((c) => c.active !== false),
    [certificates],
  );

  return {
    certificates,
    activeCertificates,
    globalEnabled,
    toggleGlobalEnabled: useCallback(
      () => setCertificatesGlobalEnabled(!readCertificatesGlobalEnabled()),
      [],
    ),
    setGlobalEnabled: useCallback(
      (enabled: boolean) => setCertificatesGlobalEnabled(enabled),
      [],
    ),
    toggleActive: useCallback((id: string) => toggleCertificateActive(id), []),
    save: useCallback((cert: ManagedCertificate) => saveCertificate(cert), []),
    remove: useCallback((id: string) => deleteCertificate(id), []),
    reset: useCallback(() => resetCertificatesCatalog(), []),
  };
}

/**
 * Hook specifically for student certificate claims and unlocked status.
 */
export function useStudentCertificates(userId?: string) {
  const { certificates, activeCertificates, globalEnabled } = useCertificatesCatalog();
  const [claimedList, setClaimedList] = useState<string[]>(() => readClaimedCertificates(userId));

  useEffect(() => {
    setClaimedList(readClaimedCertificates(userId));
    return subscribeCertificatesCatalog(() => {
      setClaimedList(readClaimedCertificates(userId));
    });
  }, [userId]);

  const claim = useCallback(
    (certId: string) => {
      const success = claimCertificate(certId, userId);
      if (success) {
        setClaimedList(readClaimedCertificates(userId));
      }
      return success;
    },
    [userId],
  );

  const isClaimed = useCallback(
    (certId: string) => {
      return claimedList.includes(certId);
    },
    [claimedList],
  );

  return {
    certificates,
    activeCertificates,
    globalEnabled,
    claimedList,
    claim,
    isClaimed,
  };
}

/**
 * Unified student certificate evaluation hook.
 * Computes multi-factor eligibility across reading time, exam mastery,
 * library progress, active study days, and XP standing.
 */
export function useEvaluatedCertificates() {
  const { user } = useAuth();
  const wallet = useWallet();
  const reading = useReadingTime();
  const { getOverallStats, getRecentAttempts, getCourseStats } = useExamProgress();
  const { activeCertificates, globalEnabled, claimedList, claim, isClaimed } =
    useStudentCertificates(user?.id);

  const overall = getOverallStats();
  const recentAttempts = getRecentAttempts(200);

  const completedByCourse = useMemo(() => {
    const map: Record<string, number> = {};
    for (const course of examCourses) {
      map[course.id] = getCourseStats(course.id, course.chapters.length).completed;
    }
    return map;
  }, [getCourseStats]);

  const streakInfo = useMemo(() => {
    const readingDays = user?.id ? getReadingActiveDays(user.id) : [];
    const examDays = recentAttempts.map((a) => a.date);
    return calcStudyStreakAndDays([...readingDays, ...examDays]);
  }, [user?.id, recentAttempts]);

  const metrics: CertificateMetricsInput = useMemo(
    () => ({
      totalStudySeconds: reading.totalSeconds,
      attempts: recentAttempts,
      completedChapters: overall.completed,
      completedByCourse,
      activeStudyDays: streakInfo.activeDays,
      currentStreak: streakInfo.currentStreak,
      lifetimeXp: wallet.lifetimeEarned,
      walletBalance: wallet.balance,
    }),
    [
      reading.totalSeconds,
      recentAttempts,
      overall.completed,
      completedByCourse,
      streakInfo.activeDays,
      streakInfo.currentStreak,
      wallet.lifetimeEarned,
      wallet.balance,
    ],
  );

  const summary = useMemo(() => deriveStudyMetricsSummary(metrics), [metrics]);

  const evaluatedCertificates: EvaluatedCertificate<ManagedCertificate>[] = useMemo(() => {
    return activeCertificates.map((tmpl) =>
      evaluateCertificate(tmpl, metrics, isClaimed(tmpl.id)),
    );
  }, [activeCertificates, metrics, isClaimed]);

  const counts = useMemo(() => {
    const unlockedCount = evaluatedCertificates.filter((c) => c.unlocked).length;
    const claimedCount = evaluatedCertificates.filter((c) => c.claimed).length;
    const readyToClaimCount = evaluatedCertificates.filter((c) => c.unlocked && !c.claimed).length;
    return {
      total: evaluatedCertificates.length,
      unlockedCount,
      claimedCount,
      readyToClaimCount,
    };
  }, [evaluatedCertificates]);

  return {
    user,
    globalEnabled,
    activeCertificates,
    evaluatedCertificates,
    claimedList,
    claim,
    isClaimed,
    metrics,
    summary,
    streakInfo,
    ...counts,
  };
}



