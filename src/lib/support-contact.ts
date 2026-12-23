/**
 * Where students write for help. Set VITE_SUPPORT_EMAIL to a mailbox that is read; until then the
 * pages say the address is not published yet instead of printing one that bounces.
 */
export const SUPPORT_EMAIL = String(
  (import.meta as ImportMeta & { env?: Record<string, string> }).env?.VITE_SUPPORT_EMAIL ?? "",
).trim();
