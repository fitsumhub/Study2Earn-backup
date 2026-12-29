import { neutralCertificate } from "@/lib/certificate-claims";
import { CERTIFICATE_TEMPLATES, type CertificateTemplate } from "@/lib/certificate-data";

const STORAGE_KEY = "study2earn-certificates-catalog";
const CATALOG_VERSION_KEY = "study2earn-certificates-catalog-version";
const CURRENT_CATALOG_VERSION = "2";
const GLOBAL_ENABLED_KEY = "study2earn-certificates-global-enabled";

export interface ManagedCertificate extends CertificateTemplate {
  active: boolean;
}

/**
 * Hydrates built-in templates with the latest criteria, skills, and default
 * requirements when upgrading from older localStorage snapshots, while
 * preserving admin active toggles and any custom-created certificates.
 */
function hydrateCatalogEntries(entries: ManagedCertificate[]): ManagedCertificate[] {
  const defaultById = new Map(CERTIFICATE_TEMPLATES.map((t) => [t.id, t]));
  return entries.map((entry) => {
    const def = defaultById.get(entry.id);
    if (!def) return neutralCertificate(entry);
    return neutralCertificate(
      {
        ...def,
        ...entry,
        requirement: entry.requirement ?? def.requirement,
        criteria: def.criteria,
        skills: def.skills,
      },
      def,
    );
  });
}

let listeners: Array<() => void> = [];

function notify() {
  for (const listener of listeners) {
    try {
      listener();
    } catch (err) {
      console.error("Error in certificate listener", err);
    }
  }
}

export function subscribeCertificatesCatalog(listener: () => void): () => void {
  listeners.push(listener);
  return () => {
    listeners = listeners.filter((l) => l !== listener);
  };
}

export function readCertificatesCatalog(): ManagedCertificate[] {
  if (typeof window === "undefined") {
    return CERTIFICATE_TEMPLATES.map((c) => ({ ...c, active: true }));
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial: ManagedCertificate[] = CERTIFICATE_TEMPLATES.map((c) => ({
        ...c,
        active: true,
      }));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      localStorage.setItem(CATALOG_VERSION_KEY, CURRENT_CATALOG_VERSION);
      return initial;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new Error("Invalid format");

    const storedVersion = localStorage.getItem(CATALOG_VERSION_KEY);
    if (storedVersion !== CURRENT_CATALOG_VERSION) {
      const defaultById = new Map(CERTIFICATE_TEMPLATES.map((t) => [t.id, t]));
      const migrated = parsed.map((entry: ManagedCertificate) => {
        const def = defaultById.get(entry.id);
        if (!def) return entry;
        return {
          ...def,
          active: entry.active !== false,
          signatory1: entry.signatory1 ?? def.signatory1,
          signatory2: entry.signatory2 ?? def.signatory2,
        };
      });
      localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
      localStorage.setItem(CATALOG_VERSION_KEY, CURRENT_CATALOG_VERSION);
      return hydrateCatalogEntries(migrated);
    }

    return hydrateCatalogEntries(parsed);
  } catch (err) {
    console.error("Failed to read certificates catalog", err);
    return CERTIFICATE_TEMPLATES.map((c) => ({ ...c, active: true }));
  }
}

export function writeCertificatesCatalog(items: ManagedCertificate[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    notify();
  } catch (err) {
    console.error("Failed to write certificates catalog", err);
  }
}

export function readCertificatesGlobalEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = localStorage.getItem(GLOBAL_ENABLED_KEY);
    if (raw === null) return true;
    return raw === "true";
  } catch {
    return true;
  }
}

export function setCertificatesGlobalEnabled(enabled: boolean) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(GLOBAL_ENABLED_KEY, String(enabled));
    notify();
  } catch (err) {
    console.error("Failed to set certificates global enabled", err);
  }
}

export function toggleCertificateActive(id: string): boolean {
  const current = readCertificatesCatalog();
  let updatedState = true;
  const next = current.map((c) => {
    if (c.id === id) {
      updatedState = !c.active;
      return { ...c, active: updatedState };
    }
    return c;
  });
  writeCertificatesCatalog(next);
  return updatedState;
}

export function saveCertificate(cert: ManagedCertificate) {
  const current = readCertificatesCatalog();
  const exists = current.some((c) => c.id === cert.id);
  const next = exists ? current.map((c) => (c.id === cert.id ? cert : c)) : [cert, ...current];
  writeCertificatesCatalog(next);
}

export function deleteCertificate(id: string) {
  const current = readCertificatesCatalog();
  const next = current.filter((c) => c.id !== id);
  writeCertificatesCatalog(next);
}

export function resetCertificatesCatalog() {
  const initial: ManagedCertificate[] = CERTIFICATE_TEMPLATES.map((c) => ({
    ...c,
    active: true,
  }));
  setCertificatesGlobalEnabled(true);
  writeCertificatesCatalog(initial);
}

// ─── Student Claimed Certificates Store ───────────────────────────────────────
const CLAIMED_STORAGE_PREFIX = "study2earn-claimed-certs-";

export function getClaimedStorageKey(userId?: string): string {
  return `${CLAIMED_STORAGE_PREFIX}${userId || "guest"}`;
}

export function readClaimedCertificates(userId?: string): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(getClaimedStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error("Failed to read claimed certificates", err);
    return [];
  }
}

export function writeClaimedCertificates(userId: string | undefined, certIds: string[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(getClaimedStorageKey(userId), JSON.stringify(certIds));
    notify();
  } catch (err) {
    console.error("Failed to write claimed certificates", err);
  }
}

export function isCertificateClaimed(certId: string, userId?: string): boolean {
  const list = readClaimedCertificates(userId);
  return list.includes(certId);
}

// The day each certificate was claimed, so the "Issued" date on the printed sheet never moves.
const ISSUE_DATES_PREFIX = "study2earn-claimed-cert-dates-";

function readIssueDates(userId?: string): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(`${ISSUE_DATES_PREFIX}${userId || "guest"}`);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

/** ISO timestamp of the claim, or undefined for certificates claimed before dates were recorded. */
export function getCertificateIssueDate(certId: string, userId?: string): string | undefined {
  const value = readIssueDates(userId)[certId];
  return typeof value === "string" && !Number.isNaN(Date.parse(value)) ? value : undefined;
}

function recordIssueDate(certId: string, userId?: string) {
  if (typeof window === "undefined") return;
  try {
    const dates = readIssueDates(userId);
    if (dates[certId]) return;
    dates[certId] = new Date().toISOString();
    localStorage.setItem(`${ISSUE_DATES_PREFIX}${userId || "guest"}`, JSON.stringify(dates));
  } catch (err) {
    console.error("Failed to record certificate issue date", err);
  }
}

export function claimCertificate(certId: string, userId?: string): boolean {
  const list = readClaimedCertificates(userId);
  if (list.includes(certId)) return false;
  recordIssueDate(certId, userId);
  writeClaimedCertificates(userId, [...list, certId]);
  return true;
}
