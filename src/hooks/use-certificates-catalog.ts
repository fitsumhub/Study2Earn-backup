import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useSyncExternalStore } from "react";
import { CERTIFICATE_TEMPLATES } from "@/lib/certificate-data";
import {
  deriveStudyMetricsSummary,
  evaluateCertificate,
  type CertificateMetricsInput,
  type EvaluatedCertificate,
} from "@/lib/certificate-evaluation";
import { useRefreshWallet, useServerUser } from "@/hooks/use-server-account";
import { errorMessage, unwrap } from "@/lib/api/client";
import { claimCertificateFn, myCertificatesFn, myStudyMetricsFn } from "@/lib/api/money.functions";
import {
  deleteCertificate,
  readCertificatesCatalog,
  readCertificatesGlobalEnabled,
  resetCertificatesCatalog,
  saveCertificate,
  setCertificatesGlobalEnabled,
  subscribeCertificatesCatalog,
  toggleCertificateActive,
  type ManagedCertificate,
} from "@/lib/certificate-store";

export const CERTIFICATES_KEY = ["platform", "certificates"] as const;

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
    setGlobalEnabled: useCallback((enabled: boolean) => setCertificatesGlobalEnabled(enabled), []),
    toggleActive: useCallback((id: string) => toggleCertificateActive(id), []),
    save: useCallback((cert: ManagedCertificate) => saveCertificate(cert), []),
    remove: useCallback((id: string) => deleteCertificate(id), []),
    reset: useCallback(() => resetCertificatesCatalog(), []),
  };
}

/**
 * A student's claimed certificates. The server records each claim and pays its bonus, and only for
 * study it recorded itself.
 */
export function useStudentCertificates() {
  const { certificates, activeCertificates, globalEnabled } = useCertificatesCatalog();
  const { user } = useServerUser();
  const qc = useQueryClient();
  const refreshWallet = useRefreshWallet();
  const userId = user?.id;
  const claims = useQuery({
    queryKey: [...CERTIFICATES_KEY, "claims", userId ?? "nobody"],
    queryFn: () => unwrap(myCertificatesFn()),
    enabled: !!userId,
    staleTime: 30_000,
  });
  const data = userId ? claims.data : undefined;
  const claimedList = useMemo(() => (data ?? []).map((c) => c.certificateId), [data]);
  const issueDates = useMemo(
    () => new Map((data ?? []).map((c) => [c.certificateId, c.claimedAt])),
    [data],
  );

  const claim = useCallback(
    async (certId: string) => {
      try {
        const result = await unwrap(claimCertificateFn({ data: { certificateId: certId } }));
        await Promise.all([qc.invalidateQueries({ queryKey: CERTIFICATES_KEY }), refreshWallet()]);
        return { ok: true as const, granted: result.granted, xp: result.xp };
      } catch (e) {
        return { ok: false as const, error: errorMessage(e) };
      }
    },
    [qc, refreshWallet],
  );

  const isClaimed = useCallback((certId: string) => claimedList.includes(certId), [claimedList]);

  return {
    certificates,
    activeCertificates,
    globalEnabled,
    claimedList,
    issueDates,
    claim,
    isClaimed,
  };
}

const NO_STUDY: CertificateMetricsInput = {
  totalStudySeconds: 0,
  attempts: [],
  completedChapters: 0,
  completedByCourse: {},
  activeStudyDays: 0,
  currentStreak: 0,
  lifetimeXp: 0,
  walletBalance: 0,
};

/**
 * Unified student certificate evaluation hook, judged on the server's record of reading time,
 * exams, active days and XP: the same numbers a claim is checked against.
 */
export function useEvaluatedCertificates() {
  const { user } = useServerUser();
  const { activeCertificates, globalEnabled, claimedList, issueDates, claim, isClaimed } =
    useStudentCertificates();
  const userId = user?.id;
  const study = useQuery({
    queryKey: [...CERTIFICATES_KEY, "metrics", userId ?? "nobody"],
    queryFn: () => unwrap(myStudyMetricsFn()),
    enabled: !!userId,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });
  const metrics: CertificateMetricsInput = (userId ? study.data : undefined) ?? NO_STUDY;
  const streakInfo = useMemo(
    () => ({ activeDays: metrics.activeStudyDays, currentStreak: metrics.currentStreak }),
    [metrics.activeStudyDays, metrics.currentStreak],
  );

  const summary = useMemo(() => deriveStudyMetricsSummary(metrics), [metrics]);

  const evaluatedCertificates: EvaluatedCertificate<ManagedCertificate>[] = useMemo(() => {
    return activeCertificates.map((tmpl) => evaluateCertificate(tmpl, metrics, isClaimed(tmpl.id)));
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
    issueDates,
    claim,
    isClaimed,
    metrics,
    summary,
    streakInfo,
    ...counts,
  };
}
