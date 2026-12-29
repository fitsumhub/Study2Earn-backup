/**
 * Pure TypeScript extractors for book, ebook, presentation, OpenDocument, rich-text,
 * markup, spreadsheet, and XPS/OXPS formats. Uses only `fflate` and Web APIs — zero DOM
 * or Node-only dependencies, and compatible with Node `--experimental-strip-types`.
 */
import { strFromU8, unzipSync } from "fflate";

const decodeEntities = (s: string): string =>
  s
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#0?39;/gi, "'")
    .replace(/&mdash;/gi, "—")
    .replace(/&ndash;/gi, "–")
    .replace(/&lsquo;/gi, "‘")
    .replace(/&rsquo;/gi, "’")
    .replace(/&ldquo;/gi, "“")
    .replace(/&rdquo;/gi, "”")
    .replace(/&hellip;/gi, "…")
    .replace(/&times;/gi, "×")
    .replace(/&divide;/gi, "÷")
    .replace(/&minus;/gi, "−")
    .replace(/&plusmn;/gi, "±")
    .replace(/&#(\d+);/g, (_, c) => {
      const code = Number(c);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : "";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, c) => {
      const code = parseInt(c, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : "";
    });

/** Decode UTF-8 or UTF-16 (with BOM) cleanly. */
export function decodeTextBytes(bytes: Uint8Array): string {
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder("utf-16le").decode(bytes.subarray(2)).replace(/^\uFEFF/, "");
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder("utf-16be").decode(bytes.subarray(2)).replace(/^\uFEFF/, "");
  }
  return new TextDecoder("utf-8").decode(bytes).replace(/^\uFEFF/, "");
}

function decodeWin1252Byte(byte: number): string {
  try {
    return new TextDecoder("windows-1252").decode(new Uint8Array([byte]));
  } catch {
    return String.fromCharCode(byte);
  }
}

/** Group paragraphs into ~380-word `[Section N]` chunks matching `extractTxt`. */
export function sectionizeText(raw: string): { text: string; sectionCount: number } {
  const cleaned = raw.replace(/\r\n?/g, "\n").trim();
  if (!cleaned) return { text: "", sectionCount: 0 };
  const paragraphs = cleaned
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  const sections: string[] = [];
  let current: string[] = [];
  let words = 0;
  for (const para of paragraphs) {
    const startsSection =
      /^(?:#{1,3}\s+|chapter\s+\d+|unit\s+\d+|module\s+\d+|section\s+\d+)/i.test(para) &&
      words >= 60;
    const paraWords = para.split(/\s+/).filter(Boolean).length;
    if ((startsSection || words + paraWords > 380) && current.length > 0) {
      sections.push(current.join("\n\n"));
      current = [];
      words = 0;
    }
    current.push(para);
    words += paraWords;
  }
  if (current.length > 0) sections.push(current.join("\n\n"));
  return {
    text: sections.map((body, idx) => `[Section ${idx + 1}]\n${body}`).join("\n\n"),
    sectionCount: sections.length,
  };
}

/** Convert HTML / XHTML markup to structured plain text preserving headings, lists, and tables. */
export function htmlToStructuredText(html: string): string {
  let s = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|head|iframe|object|embed)\b[^>]*>[\s\S]*?<\/\1>/gi, " ");

  // Preserve simple table rows as pipe-delimited lines.
  s = s.replace(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi, (_, inner: string) => {
    const cells = [...inner.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)]
      .map((m) =>
        decodeEntities(m[1].replace(/<[^>]+>/g, " "))
          .replace(/\s+/g, " ")
          .trim(),
      )
      .filter(Boolean);
    return cells.length ? `\n${cells.join(" | ")}\n` : "\n";
  });

  s = s
    .replace(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi, "\n\n# $1\n\n")
    .replace(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi, "\n\n## $1\n\n")
    .replace(/<h[3-6]\b[^>]*>([\s\S]*?)<\/h[3-6]>/gi, "\n\n### $1\n\n")
    .replace(/<li\b[^>]*>/gi, "\n- ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(
      /<\/(?:p|div|section|article|blockquote|header|footer|tr|table|ul|ol|dl|dt|dd)>/gi,
      "\n\n",
    )
    .replace(/<[^>]+>/g, " ");

  return decodeEntities(s)
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function normalizeZipPath(baseDir: string, href: string): string {
  const clean = decodeURIComponent(href.split("#")[0].split("?")[0]).replace(/\\/g, "/");
  const joined = baseDir && !clean.startsWith("/") ? `${baseDir}/${clean}` : clean;
  const parts: string[] = [];
  for (const part of joined.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") parts.pop();
    else parts.push(part);
  }
  return parts.join("/");
}

function attrValue(tag: string, name: string): string | undefined {
  const re = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i");
  const m = tag.match(re);
  return m ? decodeEntities(m[1] ?? m[2] ?? "") : undefined;
}

const naturalSort = (a: string, b: string) =>
  a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });

/* ── EPUB ──────────────────────────────────────────────────── */

export interface BookExtractOutput {
  text: string;
  unitCount: number;
  unitKind: "page" | "slide" | "section";
  warnings: string[];
  encrypted?: boolean;
  unsupportedReason?: string;
}

export function extractEpub(buffer: Uint8Array): BookExtractOutput {
  const files = unzipSync(buffer, {
    filter: (e) =>
      /\.(xml|opf|ncx|x?html?|htm)$/i.test(e.name) ||
      e.name.toLowerCase() === "meta-inf/encryption.xml",
  });
  const byLower = new Map<string, string>();
  for (const k of Object.keys(files)) byLower.set(k.toLowerCase(), k);

  // Detect DRM-encrypted EPUB content (ignore font obfuscation).
  const encKey = byLower.get("meta-inf/encryption.xml");
  if (encKey) {
    const encXml = strFromU8(files[encKey]);
    if (
      /EncryptedData/i.test(encXml) &&
      !/idpf\.org\/2008\/embedding|adobe\.com\/adept\/obfuscation/i.test(encXml) &&
      /\.(x?html?|htm)/i.test(encXml)
    ) {
      return { text: "", unitCount: 0, unitKind: "section", warnings: [], encrypted: true };
    }
  }

  let orderedPaths: string[] = [];
  const containerKey = byLower.get("meta-inf/container.xml");
  if (containerKey) {
    const containerXml = strFromU8(files[containerKey]);
    const rootfileTag = containerXml.match(/<rootfile\b[^>]*>/i)?.[0];
    const opfPath = rootfileTag ? attrValue(rootfileTag, "full-path") : undefined;
    const opfKey = opfPath ? byLower.get(normalizeZipPath("", opfPath).toLowerCase()) : undefined;
    if (opfKey) {
      const opfDir = opfKey.includes("/") ? opfKey.slice(0, opfKey.lastIndexOf("/")) : "";
      const opfXml = strFromU8(files[opfKey]);
      const manifest = new Map<string, { href: string; mediaType: string }>();
      for (const m of opfXml.matchAll(/<(?:\w+:)?item\b[^>]*>/gi)) {
        const id = attrValue(m[0], "id");
        const href = attrValue(m[0], "href");
        const mediaType = attrValue(m[0], "media-type") ?? "";
        if (id && href) manifest.set(id, { href, mediaType });
      }
      for (const m of opfXml.matchAll(/<(?:\w+:)?itemref\b[^>]*>/gi)) {
        const idref = attrValue(m[0], "idref");
        const item = idref ? manifest.get(idref) : undefined;
        if (!item) continue;
        if (item.mediaType && !/(html|xml)/i.test(item.mediaType)) continue;
        const resolved = normalizeZipPath(opfDir, item.href).toLowerCase();
        const actualKey = byLower.get(resolved);
        if (actualKey) orderedPaths.push(actualKey);
      }
    }
  }

  if (orderedPaths.length === 0) {
    orderedPaths = Object.keys(files)
      .filter((n) => /\.(x?html?|htm)$/i.test(n) && !/(^|\/)(nav|toc)\.x?html?$/i.test(n))
      .sort(naturalSort);
  }

  const chapterTexts: string[] = [];
  for (const path of orderedPaths) {
    const raw = decodeTextBytes(files[path]);
    const bodyMatch = raw.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
    const cleaned = htmlToStructuredText(bodyMatch ? bodyMatch[1] : raw);
    if (cleaned.split(/\s+/).filter(Boolean).length >= 3) chapterTexts.push(cleaned);
  }

  if (chapterTexts.length === 0) {
    return { text: "", unitCount: 0, unitKind: "section", warnings: [] };
  }
  const combined = chapterTexts.map((body, idx) => `[Section ${idx + 1}]\n${body}`).join("\n\n");
  return {
    text: combined,
    unitCount: chapterTexts.length,
    unitKind: "section",
    warnings: [],
  };
}

/* ── MOBI / AZW / AZW3 / PRC (PalmDOC) ─────────────────────── */

function decompressPalmDocLz77(input: Uint8Array): Uint8Array {
  const out: number[] = [];
  let i = 0;
  while (i < input.length) {
    const b = input[i++];
    if (b === 0x00 || (b >= 0x09 && b <= 0x7f)) {
      out.push(b);
    } else if (b >= 0x01 && b <= 0x08) {
      for (let k = 0; k < b && i < input.length; k++) out.push(input[i++]);
    } else if (b >= 0x80 && b <= 0xbf) {
      if (i >= input.length) break;
      const b2 = input[i++];
      const combined = (b << 8) | b2;
      const distance = (combined & 0x3fff) >>> 3;
      const length = (b2 & 0x07) + 3;
      if (distance === 0 || distance > out.length) continue;
      for (let k = 0; k < length; k++) {
        out.push(out[out.length - distance]);
      }
    } else {
      // 0xC0..0xFF: space + (byte ^ 0x80)
      out.push(0x20, b ^ 0x80);
    }
  }
  return new Uint8Array(out);
}

function getTrailingEntrySize(buf: Uint8Array, extraFlags: number): number {
  let num = 0;
  let end = buf.length;
  for (let bit = 15; bit >= 1; bit--) {
    if ((extraFlags & (1 << bit)) === 0) continue;
    let size = 0;
    let shift = 0;
    let pos = end - 1;
    while (pos >= 0 && shift < 28) {
      const byte = buf[pos--];
      size |= (byte & 0x7f) << shift;
      shift += 7;
      if ((byte & 0x80) !== 0) break;
    }
    if (size > end) break;
    end -= size;
    num += size;
  }
  if ((extraFlags & 1) !== 0 && end > 0) {
    num += (buf[end - 1] & 0x03) + 1;
  }
  return Math.min(num, buf.length);
}

export function extractMobi(buffer: Uint8Array): BookExtractOutput {
  if (buffer.length < 86) {
    return { text: "", unitCount: 0, unitKind: "section", warnings: [] };
  }
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  const numRecords = view.getUint16(76, false);
  if (numRecords < 2 || 78 + numRecords * 8 > buffer.length) {
    return { text: "", unitCount: 0, unitKind: "section", warnings: [] };
  }
  const offsets: number[] = [];
  for (let i = 0; i < numRecords; i++) {
    offsets.push(view.getUint32(78 + i * 8, false));
  }
  const rec0Start = offsets[0];
  const rec0End = offsets[1] ?? buffer.length;
  if (rec0Start + 16 > buffer.length || rec0End > buffer.length || rec0End <= rec0Start) {
    return { text: "", unitCount: 0, unitKind: "section", warnings: [] };
  }

  const compression = view.getUint16(rec0Start, false);
  const textRecordCount = view.getUint16(rec0Start + 8, false);
  const encryption = view.getUint16(rec0Start + 12, false);
  if (encryption !== 0) {
    return { text: "", unitCount: 0, unitKind: "section", warnings: [], encrypted: true };
  }
  if (compression === 17480) {
    return {
      text: "",
      unitCount: 0,
      unitKind: "section",
      warnings: [],
      unsupportedReason:
        "This MOBI/AZW file uses HUFF/CDIC compression, which cannot be decoded in the browser. Convert it to EPUB or PDF and upload again.",
    };
  }
  if (compression !== 1 && compression !== 2) {
    return { text: "", unitCount: 0, unitKind: "section", warnings: [] };
  }

  let encoding = 1252;
  let extraDataFlags = 0;
  if (
    rec0Start + 32 <= rec0End &&
    buffer[rec0Start + 16] === 0x4d &&
    buffer[rec0Start + 17] === 0x4f &&
    buffer[rec0Start + 18] === 0x42 &&
    buffer[rec0Start + 19] === 0x49
  ) {
    const mobiHeaderLen = view.getUint32(rec0Start + 20, false);
    encoding = view.getUint32(rec0Start + 28, false) || 1252;
    if (mobiHeaderLen >= 0xe4 && rec0Start + 0xf4 <= rec0End) {
      extraDataFlags = view.getUint16(rec0Start + 0xf2, false);
    }
  }

  const chunks: Uint8Array[] = [];
  let totalLen = 0;
  const maxRec = Math.min(textRecordCount, numRecords - 1);
  for (let i = 1; i <= maxRec; i++) {
    const start = offsets[i];
    const end = i + 1 < numRecords ? offsets[i + 1] : buffer.length;
    if (start >= buffer.length || end > buffer.length || end <= start) continue;
    let recBytes = buffer.subarray(start, end);
    if (extraDataFlags) {
      const strip = getTrailingEntrySize(recBytes, extraDataFlags);
      recBytes = recBytes.subarray(0, recBytes.length - strip);
    }
    const decoded = compression === 2 ? decompressPalmDocLz77(recBytes) : recBytes;
    chunks.push(decoded);
    totalLen += decoded.length;
  }
  const merged = new Uint8Array(totalLen);
  let pos = 0;
  for (const c of chunks) {
    merged.set(c, pos);
    pos += c.length;
  }

  let rawText = "";
  if (encoding === 65001) {
    rawText = new TextDecoder("utf-8").decode(merged);
  } else {
    try {
      rawText = new TextDecoder("windows-1252").decode(merged);
    } catch {
      rawText = new TextDecoder("latin1").decode(merged);
    }
  }

  const structured = /<\/?(?:p|div|html|body|h[1-6]|br)\b/i.test(rawText)
    ? htmlToStructuredText(rawText)
    : rawText.replace(/\r\n?/g, "\n").trim();
  const { text, sectionCount } = sectionizeText(structured);
  return { text, unitCount: sectionCount, unitKind: "section", warnings: [] };
}

/* ── RTF ───────────────────────────────────────────────────── */

const RTF_SKIP_DESTS = new Set([
  "fonttbl",
  "colortbl",
  "stylesheet",
  "info",
  "pict",
  "object",
  "header",
  "footer",
  "headerl",
  "headerr",
  "footerl",
  "footerr",
  "headerf",
  "footerf",
  "themedata",
  "colorschememapping",
  "latentstyles",
  "datastore",
  "rsidtbl",
  "generator",
  "mmathpr",
  "xmlnstbl",
]);

export function extractRtf(buffer: Uint8Array): BookExtractOutput {
  const input = new TextDecoder("latin1").decode(buffer);
  const stack: Array<{ skip: boolean; uc: number }> = [{ skip: false, uc: 1 }];
  let out = "";
  let i = 0;

  while (i < input.length) {
    const ch = input[i];
    if (ch === "{") {
      const top = stack[stack.length - 1];
      stack.push({ skip: top.skip, uc: top.uc });
      i++;
      continue;
    }
    if (ch === "}") {
      if (stack.length > 1) stack.pop();
      i++;
      continue;
    }
    const top = stack[stack.length - 1];
    if (ch === "\\") {
      i++;
      if (i >= input.length) break;
      const next = input[i];
      if (next === "\\") {
        if (!top.skip) out += "\\";
        i++;
      } else if (next === "{" || next === "}") {
        if (!top.skip) out += next;
        i++;
      } else if (next === "*") {
        top.skip = true;
        i++;
      } else if (next === "~") {
        if (!top.skip) out += " ";
        i++;
      } else if (next === "-") {
        i++;
      } else if (next === "_") {
        if (!top.skip) out += "-";
        i++;
      } else if (next === "'") {
        const hex = input.slice(i + 1, i + 3);
        if (/^[0-9a-f]{2}$/i.test(hex)) {
          if (!top.skip) out += decodeWin1252Byte(parseInt(hex, 16));
          i += 3;
        } else {
          i++;
        }
      } else if (/[a-zA-Z]/.test(next)) {
        let word = "";
        while (i < input.length && /[a-zA-Z]/.test(input[i])) word += input[i++];
        let sign = 1;
        let numStr = "";
        if (input[i] === "-") {
          sign = -1;
          i++;
        }
        while (i < input.length && /[0-9]/.test(input[i])) numStr += input[i++];
        if (input[i] === " ") i++;
        const param = numStr ? sign * parseInt(numStr, 10) : null;

        if (RTF_SKIP_DESTS.has(word)) {
          top.skip = true;
        } else if (word === "uc" && param !== null) {
          top.uc = Math.max(0, param);
        } else if (!top.skip) {
          if (word === "u" && param !== null) {
            const code = param < 0 ? param + 65536 : param;
            out += String.fromCharCode(code);
            // Skip `uc` fallback ANSI chars (or escaped \'hh).
            for (let s = 0; s < top.uc && i < input.length; s++) {
              if (input[i] === "\\" && input[i + 1] === "'") i += 4;
              else if (input[i] === "{" || input[i] === "}") break;
              else i++;
            }
          } else if (word === "par" || word === "line" || word === "sect" || word === "page") {
            out += "\n\n";
          } else if (word === "tab") {
            out += "\t";
          } else if (word === "emdash") {
            out += "—";
          } else if (word === "endash") {
            out += "–";
          } else if (word === "bullet") {
            out += "•";
          } else if (word === "lquote") {
            out += "‘";
          } else if (word === "rquote") {
            out += "’";
          } else if (word === "ldblquote") {
            out += "“";
          } else if (word === "rdblquote") {
            out += "”";
          }
        }
      } else {
        i++;
      }
      continue;
    }
    if (!top.skip && ch !== "\r" && ch !== "\n") {
      out += ch;
    }
    i++;
  }

  const normalized = out
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  const { text, sectionCount } = sectionizeText(normalized);
  return { text, unitCount: sectionCount, unitKind: "section", warnings: [] };
}

/* ── OpenDocument (.odt, .odp, .ods) ───────────────────────── */

function odfTextRuns(xml: string): string {
  return decodeEntities(
    xml
      .replace(/<text:line-break\s*\/?>/gi, "\n")
      .replace(/<text:tab\s*\/?>/gi, "\t")
      .replace(/<text:s\b[^>]*\/>/gi, " ")
      .replace(/<[^>]+>/g, ""),
  )
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

function parseOdfBlock(xml: string): string {
  const lines: string[] = [];
  const withTables = xml.replace(/<table:table\b[^>]*>([\s\S]*?)<\/table:table>/gi, (tbl) => {
    const rows = [...tbl.matchAll(/<table:table-row\b[^>]*>([\s\S]*?)<\/table:table-row>/gi)]
      .map((r) =>
        [...r[1].matchAll(/<table:table-cell\b[^>]*>([\s\S]*?)<\/table:table-cell>/gi)]
          .map((c) => odfTextRuns(c[1]).replace(/\s+/g, " "))
          .join(" | "),
      )
      .filter((row) => row.replace(/[|\s]/g, "").length > 0);
    return rows.length ? `<text:p>[Table]\n${rows.join("\n")}</text:p>` : "";
  });
  for (const m of withTables.matchAll(/<text:(h|p)\b([^>]*)>([\s\S]*?)<\/text:\1>/gi)) {
    const body = odfTextRuns(m[3]);
    if (!body) continue;
    if (m[1].toLowerCase() === "h") {
      const level = Math.min(3, Math.max(1, Number(attrValue(m[2], "text:outline-level") ?? 1)));
      lines.push("", `${"#".repeat(level)} ${body}`);
    } else {
      lines.push(body);
    }
  }
  return lines
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function extractOdt(buffer: Uint8Array): BookExtractOutput {
  const files = unzipSync(buffer, { filter: (e) => e.name === "content.xml" });
  const xmlBytes = files["content.xml"];
  if (!xmlBytes) return { text: "", unitCount: 0, unitKind: "section", warnings: [] };
  const parsed = parseOdfBlock(strFromU8(xmlBytes));
  const { text, sectionCount } = sectionizeText(parsed);
  return { text, unitCount: sectionCount, unitKind: "section", warnings: [] };
}

export function extractOdp(buffer: Uint8Array): BookExtractOutput {
  const files = unzipSync(buffer, { filter: (e) => e.name === "content.xml" });
  const xmlBytes = files["content.xml"];
  if (!xmlBytes) return { text: "", unitCount: 0, unitKind: "slide", warnings: [] };
  const xml = strFromU8(xmlBytes);
  const pages = [...xml.matchAll(/<draw:page\b[^>]*>([\s\S]*?)<\/draw:page>/gi)];
  if (!pages.length) return { text: "", unitCount: 0, unitKind: "slide", warnings: [] };
  const total = pages.length;
  const parts = pages.map((p, idx) => {
    let slideXml = p[1];
    let notes = "";
    slideXml = slideXml.replace(
      /<presentation:notes\b[^>]*>([\s\S]*?)<\/presentation:notes>/gi,
      (_, nXml: string) => {
        const nText = parseOdfBlock(nXml);
        if (nText) notes = notes ? `${notes} ${nText}` : nText;
        return "";
      },
    );
    const body = parseOdfBlock(slideXml);
    return `--- [Slide ${idx + 1} of ${total}] ---\n${body}${notes ? `\nSpeaker notes: ${notes}` : ""}`;
  });
  return { text: parts.join("\n\n"), unitCount: total, unitKind: "slide", warnings: [] };
}

export function extractOds(buffer: Uint8Array): BookExtractOutput {
  const files = unzipSync(buffer, { filter: (e) => e.name === "content.xml" });
  const xmlBytes = files["content.xml"];
  if (!xmlBytes) return { text: "", unitCount: 0, unitKind: "section", warnings: [] };
  const xml = strFromU8(xmlBytes);
  const tables = [...xml.matchAll(/<table:table\b([^>]*)>([\s\S]*?)<\/table:table>/gi)];
  const sections: string[] = [];
  for (const t of tables) {
    const name = attrValue(t[1], "table:name") || `Sheet ${sections.length + 1}`;
    const rows = [...t[2].matchAll(/<table:table-row\b[^>]*>([\s\S]*?)<\/table:table-row>/gi)]
      .map((r) =>
        [...r[1].matchAll(/<table:table-cell\b[^>]*>([\s\S]*?)<\/table:table-cell>/gi)]
          .map((c) => odfTextRuns(c[1]).replace(/\s+/g, " "))
          .join(" | "),
      )
      .filter((row) => row.replace(/[|\s]/g, "").length > 0);
    if (rows.length) {
      sections.push(`[Section ${sections.length + 1}]\n# ${name}\n[Table]\n${rows.join("\n")}`);
    }
  }
  return {
    text: sections.join("\n\n"),
    unitCount: sections.length,
    unitKind: "section",
    warnings: [],
  };
}

/* ── FictionBook (.fb2) ────────────────────────────────────── */

export function extractFb2(buffer: Uint8Array): BookExtractOutput {
  const xml = decodeTextBytes(buffer);
  const titleMatch = xml.match(/<book-title\b[^>]*>([\s\S]*?)<\/book-title>/i);
  const bodyMatch = xml.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
  const content = (bodyMatch ? bodyMatch[1] : xml)
    .replace(/<title\b[^>]*>([\s\S]*?)<\/title>/gi, "\n\n## $1\n\n")
    .replace(/<subtitle\b[^>]*>([\s\S]*?)<\/subtitle>/gi, "\n\n### $1\n\n")
    .replace(/<\/(?:p|v|text-author)>/gi, "\n\n")
    .replace(/<empty-line\s*\/?>/gi, "\n\n")
    .replace(/<[^>]+>/g, " ");
  const full = `${titleMatch ? `# ${decodeEntities(titleMatch[1].replace(/<[^>]+>/g, "")).trim()}\n\n` : ""}${decodeEntities(content)}`;
  const normalized = full
    .replace(/[ \t]+\n/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  const { text, sectionCount } = sectionizeText(normalized);
  return { text, unitCount: sectionCount, unitKind: "section", warnings: [] };
}

/* ── XPS / OXPS ────────────────────────────────────────────── */

export function extractXps(buffer: Uint8Array): BookExtractOutput {
  const files = unzipSync(buffer, {
    filter: (e) => /\.fpage$/i.test(e.name),
  });
  const pages = Object.keys(files).sort(naturalSort);
  if (!pages.length) return { text: "", unitCount: 0, unitKind: "page", warnings: [] };
  const parts = pages.map((name, i) => {
    const xml = strFromU8(files[name]);
    const strings = [...xml.matchAll(/\bUnicodeString="([^"]*)"/g)]
      .map((m) => decodeEntities(m[1]).trim())
      .filter(Boolean);
    return `--- [Page ${i + 1} of ${pages.length}] ---\n${strings.join(" ")}`;
  });
  return { text: parts.join("\n\n"), unitCount: pages.length, unitKind: "page", warnings: [] };
}

/* ── XLSX / XLSM ───────────────────────────────────────────── */

export function extractXlsx(buffer: Uint8Array): BookExtractOutput {
  const files = unzipSync(buffer, {
    filter: (e) =>
      e.name === "xl/sharedStrings.xml" ||
      e.name === "xl/workbook.xml" ||
      /^xl\/worksheets\/sheet\d+\.xml$/i.test(e.name),
  });
  const shared: string[] = [];
  if (files["xl/sharedStrings.xml"]) {
    const xml = strFromU8(files["xl/sharedStrings.xml"]);
    for (const si of xml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/gi)) {
      const text = [...si[1].matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/gi)]
        .map((m) => decodeEntities(m[1]))
        .join("");
      shared.push(text);
    }
  }
  const sheetNames: string[] = [];
  if (files["xl/workbook.xml"]) {
    const xml = strFromU8(files["xl/workbook.xml"]);
    for (const s of xml.matchAll(/<sheet\b[^>]*>/gi)) {
      sheetNames.push(attrValue(s[0], "name") || `Sheet ${sheetNames.length + 1}`);
    }
  }
  const sheetKeys = Object.keys(files)
    .filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(n))
    .sort(naturalSort);
  const sections: string[] = [];
  sheetKeys.forEach((key, idx) => {
    const xml = strFromU8(files[key]);
    const rows = [...xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/gi)]
      .map((r) => {
        const vals: string[] = [];
        for (const c of r[1].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/gi)) {
          const type = attrValue(c[1], "t");
          if (type === "s") {
            const v = c[2].match(/<v>(\d+)<\/v>/i)?.[1];
            vals.push(v !== undefined ? (shared[Number(v)] ?? "") : "");
          } else if (type === "inlineStr") {
            vals.push(
              [...c[2].matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/gi)]
                .map((m) => decodeEntities(m[1]))
                .join(""),
            );
          } else {
            const v = c[2].match(/<v>([^<]*)<\/v>/i)?.[1];
            vals.push(v !== undefined ? decodeEntities(v) : "");
          }
        }
        return vals
          .map((v) => v.replace(/\s+/g, " ").trim())
          .filter(Boolean)
          .join(" | ");
      })
      .filter(Boolean);
    if (rows.length) {
      const title = sheetNames[idx] || `Sheet ${idx + 1}`;
      sections.push(`[Section ${sections.length + 1}]\n# ${title}\n[Table]\n${rows.join("\n")}`);
    }
  });
  return {
    text: sections.join("\n\n"),
    unitCount: sections.length,
    unitKind: "section",
    warnings: [],
  };
}

/* ── LaTeX (.tex) ──────────────────────────────────────────── */

export function extractLatex(buffer: Uint8Array): BookExtractOutput {
  let s = decodeTextBytes(buffer).replace(/\r\n?/g, "\n");
  // Drop preamble when \begin{document} exists.
  const beginDoc = s.indexOf("\\begin{document}");
  if (beginDoc >= 0) s = s.slice(beginDoc + "\\begin{document}".length);
  s = s.replace(/\\end\{document\}[\s\S]*$/, "");
  // Strip % comments (not escaped \%).
  s = s.replace(/(^|[^\\])%[^\n]*/g, "$1");
  s = s
    .replace(/\\chapter\*?\{([^}]+)\}/g, "\n\n# $1\n\n")
    .replace(/\\section\*?\{([^}]+)\}/g, "\n\n## $1\n\n")
    .replace(/\\subsection\*?\{([^}]+)\}/g, "\n\n### $1\n\n")
    .replace(/\\item\b\s*/g, "\n- ")
    .replace(/\\(?:textbf|textit|emph|underline|textrm|textsf|texttt)\{([^}]*)\}/g, "$1")
    .replace(/\\(?:begin|end)\{(?:itemize|enumerate|document|center|figure|table)\}/g, "\n")
    .replace(/\\%/g, "%")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  const { text, sectionCount } = sectionizeText(s);
  return { text, unitCount: sectionCount, unitKind: "section", warnings: [] };
}

/* ── MHTML (.mhtml / .mht) ─────────────────────────────────── */

function decodeQuotedPrintable(raw: string): string {
  return raw
    .replace(/=\r?\n/g, "")
    .replace(/=([0-9A-F]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

export function extractMhtml(buffer: Uint8Array): BookExtractOutput {
  const raw = decodeTextBytes(buffer);
  const htmlIdx = raw.search(/Content-Type:\s*text\/html/i);
  if (htmlIdx >= 0) {
    const part = raw.slice(htmlIdx);
    const bodyStart = part.search(/\r?\n\r?\n/);
    if (bodyStart >= 0) {
      const headers = part.slice(0, bodyStart);
      let body = part.slice(bodyStart).trim();
      const nextBoundary = body.search(/\r?\n--[A-Za-z0-9'()+_,-./:=? ]{6,}/);
      if (nextBoundary > 0) body = body.slice(0, nextBoundary);
      if (/quoted-printable/i.test(headers)) body = decodeQuotedPrintable(body);
      const structured = htmlToStructuredText(body);
      const { text, sectionCount } = sectionizeText(structured);
      return { text, unitCount: sectionCount, unitKind: "section", warnings: [] };
    }
  }
  const { text, sectionCount } = sectionizeText(htmlToStructuredText(raw));
  return { text, unitCount: sectionCount, unitKind: "section", warnings: [] };
}

/* ── CSV / TSV / JSON ──────────────────────────────────────── */

export function extractDelimited(buffer: Uint8Array, sep: "," | "\t"): BookExtractOutput {
  const raw = decodeTextBytes(buffer).replace(/\r\n?/g, "\n").trim();
  if (!raw) return { text: "", unitCount: 0, unitKind: "section", warnings: [] };
  const lines = raw
    .split("\n")
    .filter((l) => l.trim().length > 0)
    .slice(0, 5000)
    .map((line) =>
      line
        .split(sep)
        .map((c) => c.replace(/^"(.*)"$/, "$1").trim())
        .join(" | "),
    );
  const { text, sectionCount } = sectionizeText(`[Table]\n${lines.join("\n")}`);
  return { text, unitCount: sectionCount, unitKind: "section", warnings: [] };
}

export function extractJsonText(buffer: Uint8Array): BookExtractOutput {
  const raw = decodeTextBytes(buffer).trim();
  if (!raw) return { text: "", unitCount: 0, unitKind: "section", warnings: [] };
  let formatted = raw;
  try {
    const parsed = JSON.parse(raw) as unknown;
    formatted = JSON.stringify(parsed, null, 2);
  } catch {
    // Keep raw text if slightly malformed
  }
  const { text, sectionCount } = sectionizeText(formatted);
  return { text, unitCount: sectionCount, unitKind: "section", warnings: [] };
}

/* ── DjVu (uncompressed TXTa chunks) ───────────────────────── */

export function extractDjvu(buffer: Uint8Array): BookExtractOutput {
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  const textChunks: string[] = [];
  let sawCompressedText = false;
  const asc = (off: number, len: number) =>
    String.fromCharCode(...buffer.subarray(off, Math.min(off + len, buffer.length)));

  if (buffer.length >= 16 && asc(0, 8) === "AT&TFORM") {
    const scan = (start: number, end: number) => {
      let p = start;
      while (p + 8 <= end) {
        const id = asc(p, 4);
        const size = view.getUint32(p + 4, false);
        const bodyStart = p + 8;
        const bodyEnd = Math.min(bodyStart + size, end);
        if (id === "FORM" && size >= 4) {
          scan(bodyStart + 4, bodyEnd);
        } else if (id === "TXTa" && size >= 4) {
          const strLen = Math.min(view.getUint32(bodyStart, false), size - 4);
          if (strLen > 0) {
            const t = new TextDecoder("utf-8")
              .decode(buffer.subarray(bodyStart + 4, bodyStart + 4 + strLen))
              .trim();
            if (t) textChunks.push(t);
          }
        } else if (id === "TXTz") {
          sawCompressedText = true;
        }
        p = bodyEnd + (size & 1);
      }
    };
    scan(12, buffer.length);
  }
  if (textChunks.length > 0) {
    const combined = textChunks
      .map((t, i) => `--- [Page ${i + 1} of ${textChunks.length}] ---\n${t}`)
      .join("\n\n");
    return { text: combined, unitCount: textChunks.length, unitKind: "page", warnings: [] };
  }
  return {
    text: "",
    unitCount: 0,
    unitKind: "page",
    warnings: [],
    unsupportedReason: sawCompressedText
      ? "This DjVu book uses BZZ-compressed text that browsers cannot decode directly. Convert it to PDF or EPUB and upload again."
      : "This DjVu book has no readable text layer (it appears to be scanned images). Convert it to PDF and upload again so OCR can read it.",
  };
}
