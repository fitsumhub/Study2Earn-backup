import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";

import { ADMIN_KEY } from "@/hooks/use-admin-records";
import { useServerUser } from "@/hooks/use-server-account";
import { adminWithheldExamsFn } from "@/lib/api/admin-stats.functions";
import { roleCan } from "@/lib/platform/constants";
import { unwrap } from "@/lib/api/client";
import {
  clearIntegrityEvents,
  DEFAULT_RULES,
  dismissAllIntegrityEvents,
  downloadIntegrityAuditCsv,
  markServerEvents,
  readIntegrityEvents,
  readIntegrityRules,
  readServerReviews,
  recordIntegrityEvent,
  resetIntegrityRules,
  resolveAllIntegrityEvents,
  serverExamEvent,
  setIntegrityEventStatus,
  subscribeIntegrity,
  updateIntegrityRule,
  type IntegrityEvent,
  type IntegrityRuleConfig,
  type IntegrityRuleId,
  type IntegrityRules,
  type IntegrityStatus,
} from "@/lib/integrity-store";

/**
 * Live-synced access to the anti-abuse rule config and the violation log for
 * the admin Moderation console. Changes persist to localStorage and broadcast
 * to every subscriber (admin + the in-app enforcers like the reading timer).
 * The log starts with the exam passes the server refused XP for.
 */
export function useIntegrity() {
  const [rules, setRules] = useState<IntegrityRules>(DEFAULT_RULES);
  const [localEvents, setLocalEvents] = useState<IntegrityEvent[]>([]);
  const [reviews, setReviews] = useState<Record<string, IntegrityStatus>>({});
  const { user } = useServerUser();
  const withheld = useQuery({
    queryKey: [...ADMIN_KEY, "withheld"],
    queryFn: () => unwrap(adminWithheldExamsFn()),
    enabled: roleCan(user?.role, "users.manage"),
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
  const serverEvents = useMemo(
    () => (withheld.data ?? []).map((r) => serverExamEvent(r, reviews[`srv-${r.id}`])),
    [withheld.data, reviews],
  );
  const events = useMemo(() => [...serverEvents, ...localEvents], [serverEvents, localEvents]);
  const openServerIds = useCallback(
    () => serverEvents.filter((e) => e.status === "auto").map((e) => e.id),
    [serverEvents],
  );

  useEffect(() => {
    const refresh = () => {
      setRules(readIntegrityRules());
      setLocalEvents(readIntegrityEvents());
      setReviews(readServerReviews());
    };
    refresh();
    return subscribeIntegrity(refresh);
  }, []);

  const updateRule = useCallback((id: IntegrityRuleId, patch: Partial<IntegrityRuleConfig>) => {
    updateIntegrityRule(id, patch);
  }, []);

  const toggleRule = useCallback((id: IntegrityRuleId) => {
    updateIntegrityRule(id, { enabled: !readIntegrityRules()[id].enabled });
  }, []);

  const resetRules = useCallback(() => resetIntegrityRules(), []);

  const setEventStatus = useCallback((id: string, status: IntegrityStatus) => {
    if (id.startsWith("srv-")) markServerEvents([id], status);
    else setIntegrityEventStatus(id, status);
  }, []);

  const resolveAll = useCallback(() => {
    resolveAllIntegrityEvents();
    markServerEvents(openServerIds(), "reviewed");
  }, [openServerIds]);
  const dismissAll = useCallback(() => {
    dismissAllIntegrityEvents();
    markServerEvents(openServerIds(), "dismissed");
  }, [openServerIds]);
  // Server records are kept; clearing only marks them dismissed in this browser.
  const clearAll = useCallback(() => {
    clearIntegrityEvents();
    markServerEvents(
      serverEvents.map((e) => e.id),
      "dismissed",
    );
  }, [serverEvents]);
  const recordEvent = useCallback(
    (input: Omit<IntegrityEvent, "id" | "at" | "status"> & { status?: IntegrityStatus }) => {
      recordIntegrityEvent(input);
    },
    [],
  );
  const exportCsv = useCallback(() => downloadIntegrityAuditCsv(events), [events]);

  return {
    rules,
    events,
    activeRuleCount: (Object.keys(rules) as IntegrityRuleId[]).filter((id) => rules[id].enabled)
      .length,
    updateRule,
    toggleRule,
    resetRules,
    setEventStatus,
    resolveAll,
    dismissAll,
    clearAll,
    recordEvent,
    exportCsv,
  };
}
