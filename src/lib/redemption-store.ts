/**
 * A reward bought with XP. The record lives on the server (it is a row in the XP ledger);
 * this is the shape the screens show.
 *
 * Records written to `study2earn-redemptions` by older versions are left in the browser untouched,
 * but are no longer read: the XP they "spent" was never checked by the server.
 */
export type RedemptionRecord = {
  id: string;
  userId: string;
  userName?: string;
  title: string;
  xp: number;
  tag: string;
  redeemedAt: string;
  voucherCode: string;
};

/** The short code printed on a receipt, derived from the server's record id. */
export const voucherCodeFor = (id: string) => `S2E-${id.replace(/-/g, "").slice(-6).toUpperCase()}`;
