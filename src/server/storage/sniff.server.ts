/**
 * Decide what an uploaded file REALLY is from its leading bytes — never from its extension or
 * the browser-supplied Content-Type, both of which an attacker controls.
 * SVG (scriptable), HTML, executables and everything else are simply "unknown" and refused.
 */
export type Sniffed = { kind: "pdf" | "image"; mime: string; ext: string };

const startsWith = (b: Uint8Array, sig: number[], at = 0) => sig.every((v, i) => b[at + i] === v);

export function sniff(bytes: Uint8Array): Sniffed | null {
  if (bytes.length < 12) return null;
  // PDF: the spec allows up to 1 KiB of junk before the header.
  const head = Buffer.from(bytes.subarray(0, Math.min(1024, bytes.length))).toString("latin1");
  if (head.includes("%PDF-")) return { kind: "pdf", mime: "application/pdf", ext: "pdf" };
  if (startsWith(bytes, [0xff, 0xd8, 0xff]))
    return { kind: "image", mime: "image/jpeg", ext: "jpg" };
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    return { kind: "image", mime: "image/png", ext: "png" };
  if (
    startsWith(bytes, [0x47, 0x49, 0x46, 0x38]) &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return { kind: "image", mime: "image/gif", ext: "gif" };
  }
  if (
    startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)
  ) {
    return { kind: "image", mime: "image/webp", ext: "webp" };
  }
  return null;
}

/** A filename safe to put in a Content-Disposition header and on disk listings. */
export function safeFileName(name: string, fallback = "file"): string {
  const base = String(name ?? "")
    .normalize("NFC")
    .replace(/[\\/]+/g, "_")
    // Control characters are exactly what a stored file name must not contain.
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f"<>:|?*]+/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
  return base && base !== "." && base !== ".." ? base : fallback;
}
