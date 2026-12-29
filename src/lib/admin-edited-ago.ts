/** "Edited 5 min ago", or null when the exam has no edit timestamp yet. */
export function editedAgo(iso?: string | null, now = Date.now()): string | null {
  const t = Date.parse(iso ?? "");
  if (!t) return null;
  const mins = Math.max(0, Math.round((now - t) / 60_000));
  if (mins < 1) return "Edited just now";
  if (mins < 60) return `Edited ${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `Edited ${hours} hr ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `Edited ${days} day${days === 1 ? "" : "s"} ago`;
  return `Edited ${new Date(t).toLocaleDateString()}`;
}
