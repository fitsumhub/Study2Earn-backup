import { LIMITS } from "./constants";

export type RotationDeg = 0 | 90 | 180 | 270;

export type JpegPage = {
  bytes: Uint8Array;
  width: number;
  height: number;
};

export function isPdfFile(file: Pick<File, "type" | "name">): boolean {
  return file.type === "application/pdf" || /\.pdf$/i.test(file.name);
}

export function isPhotoFile(file: Pick<File, "type" | "name">): boolean {
  return (
    /^image\/(jpeg|jpg|png|webp|gif|bmp|avif|heic|heif)$/i.test(file.type) ||
    /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i.test(file.name)
  );
}

const enc = new TextEncoder();

function concatChunks(chunks: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const c of chunks) total += c.byteLength;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

/**
 * Assemble one or more JPEG images into a spec-compliant single or multi-page PDF 1.4 buffer.
 * Each page's MediaBox adapts to portrait or landscape aspect ratio so exam photos fill the page cleanly.
 */
export function buildPdfFromJpegs(pages: readonly JpegPage[]): Uint8Array {
  if (!pages.length) {
    throw new Error("At least one page image is required to build a PDF.");
  }

  const chunks: Uint8Array[] = [];
  let cursor = 0;
  const pushText = (s: string) => {
    const b = enc.encode(s);
    chunks.push(b);
    cursor += b.byteLength;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    cursor += b.byteLength;
  };

  // Binary comment marker signals binary content to PDF parsers per ISO 32000-1 §7.5.2.
  pushBytes(
    new Uint8Array([
      0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a,
    ]),
  );

  const totalObjs = 2 + pages.length * 3;
  const offsets = new Array<number>(totalObjs + 1).fill(0);
  const kidRefs: string[] = [];

  for (let i = 0; i < pages.length; i++) {
    kidRefs.push(`${3 + i * 3} 0 R`);
  }

  // 1: Catalog
  offsets[1] = cursor;
  pushText("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  // 2: Pages root
  offsets[2] = cursor;
  pushText(
    `2 0 obj\n<< /Type /Pages /Kids [${kidRefs.join(" ")}] /Count ${pages.length} >>\nendobj\n`,
  );

  for (let i = 0; i < pages.length; i++) {
    const p = pages[i];
    const w = Math.max(1, Math.round(p.width));
    const h = Math.max(1, Math.round(p.height));
    const base = 3 + i * 3;
    const pageId = base;
    const imgId = base + 1;
    const contentId = base + 2;

    // Fit nicely inside standard A4 reading width (portrait 595pt, landscape 842pt).
    let pageW: number;
    let pageH: number;
    if (w > h) {
      pageW = 841.89;
      pageH = Number(((h / w) * pageW).toFixed(2));
      if (pageH > 1190) {
        pageH = 1190;
        pageW = Number(((w / h) * pageH).toFixed(2));
      }
    } else {
      pageW = 595.28;
      pageH = Number(((h / w) * pageW).toFixed(2));
      if (pageH > 1400) {
        pageH = 1400;
        pageW = Number(((w / h) * pageH).toFixed(2));
      }
    }

    offsets[pageId] = cursor;
    pushText(
      `${pageId} 0 obj\n` +
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] ` +
        `/Resources << /ProcSet [/PDF /ImageC] /XObject << /Im0 ${imgId} 0 R >> >> ` +
        `/Contents ${contentId} 0 R >>\n` +
        `endobj\n`,
    );

    offsets[imgId] = cursor;
    pushText(
      `${imgId} 0 obj\n` +
        `<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.bytes.byteLength} >>\n` +
        `stream\n`,
    );
    pushBytes(p.bytes);
    pushText("\nendstream\nendobj\n");

    const drawStream = `q\n${pageW} 0 0 ${pageH} 0 0 cm\n/Im0 Do\nQ\n`;
    offsets[contentId] = cursor;
    pushText(
      `${contentId} 0 obj\n<< /Length ${drawStream.length} >>\nstream\n${drawStream}endstream\nendobj\n`,
    );
  }

  const xrefOffset = cursor;
  pushText(`xref\n0 ${totalObjs + 1}\n`);
  pushText("0000000000 65535 f \r\n");
  for (let id = 1; id <= totalObjs; id++) {
    pushText(`${String(offsets[id]).padStart(10, "0")} 00000 n \r\n`);
  }
  pushText(`trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  return concatChunks(chunks);
}

async function decodeDrawable(file: File): Promise<{
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === "function") {
    try {
      const bmp = await createImageBitmap(file);
      return {
        width: bmp.width,
        height: bmp.height,
        draw: (ctx, w, h) => ctx.drawImage(bmp, 0, 0, w, h),
        cleanup: () => bmp.close(),
      };
    } catch {
      // Fallback to <img> element below if createImageBitmap rejects a particular image format.
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Could not decode photo "${file.name}".`));
      el.src = url;
    });
    return {
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
      cleanup: () => URL.revokeObjectURL(url),
    };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

/**
 * Decode a browser image File, apply optional rotation + aspect-preserving resize onto a white
 * background (handles transparent PNGs safely), and encode crisp JPEG bytes.
 */
export async function renderPhotoToJpeg(
  file: File,
  rotation: RotationDeg = 0,
  maxDim = 1850,
  quality = 0.86,
): Promise<JpegPage> {
  const src = await decodeDrawable(file);
  try {
    const swap = rotation === 90 || rotation === 270;
    const rawW = swap ? src.height : src.width;
    const rawH = swap ? src.width : src.height;
    const longest = Math.max(rawW, rawH);
    const scale = longest > maxDim ? maxDim / longest : 1;
    const targetW = Math.max(1, Math.round(rawW * scale));
    const targetH = Math.max(1, Math.round(rawH * scale));
    const drawW = swap ? targetH : targetW;
    const drawH = swap ? targetW : targetH;

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context is unavailable.");

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.translate(targetW / 2, targetH / 2);
    if (rotation !== 0) ctx.rotate((rotation * Math.PI) / 180);
    src.draw(ctx, drawW, drawH);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", quality),
    );
    if (!blob) throw new Error(`Could not convert "${file.name}" to JPEG.`);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    return { bytes, width: targetW, height: targetH };
  } finally {
    src.cleanup();
  }
}

export type PhotoPageInput = {
  file: File;
  rotation?: RotationDeg;
};

/**
 * Prepare a camera/phone exam photo for native upload as `exam-photo` (server expects JPEG/PNG/WebP/GIF ≤ 6 MB).
 * Rotates when needed, converts uncommon image formats (BMP/AVIF/HEIC) to JPEG, and compresses oversized photos.
 */
export async function preparePhotoForUpload(
  file: File,
  rotation: RotationDeg = 0,
  maxBytes = LIMITS.imageMaxBytes,
): Promise<File> {
  const needsConvert =
    rotation !== 0 ||
    !/^image\/(jpeg|png|webp|gif)$/i.test(file.type) ||
    !/\.(jpe?g|png|webp|gif)$/i.test(file.name) ||
    file.size > maxBytes;
  if (!needsConvert) return file;

  let jpg = await renderPhotoToJpeg(file, rotation, 2000, 0.88);
  if (jpg.bytes.byteLength > maxBytes) {
    jpg = await renderPhotoToJpeg(file, rotation, 1500, 0.76);
  }
  const base = file.name.replace(/\.[^.]+$/, "").slice(0, 80) || "exam-photo";
  const stable = new Uint8Array(jpg.bytes.byteLength);
  stable.set(jpg.bytes);
  return new File([stable], `${base}.jpg`, { type: "image/jpeg" });
}

/**
 * Convert 1 or more exam/test photos into a single valid `.pdf` File ready for `uploadFile(..., "exam-pdf")`.
 * Automatically adjusts resolution/compression once if a burst of large photos exceeds `maxBytes`.
 */
export async function photosToPdfFile(
  items: readonly PhotoPageInput[],
  opts: {
    name?: string;
    maxBytes?: number;
    onProgress?: (done: number, total: number) => void;
    signal?: AbortSignal;
  } = {},
): Promise<File> {
  if (!items.length) throw new Error("Select at least one photo.");
  const maxBytes = opts.maxBytes ?? LIMITS.pdfMaxBytes;

  const renderPass = async (maxDim: number, quality: number): Promise<Uint8Array> => {
    const pages: JpegPage[] = [];
    for (let i = 0; i < items.length; i++) {
      if (opts.signal?.aborted) {
        throw new DOMException("Conversion cancelled.", "AbortError");
      }
      const page = await renderPhotoToJpeg(items[i].file, items[i].rotation ?? 0, maxDim, quality);
      pages.push(page);
      opts.onProgress?.(i + 1, items.length);
    }
    return buildPdfFromJpegs(pages);
  };

  let pdfBytes = await renderPass(1850, 0.86);
  if (pdfBytes.byteLength > maxBytes) {
    pdfBytes = await renderPass(1350, 0.72);
  }
  if (pdfBytes.byteLength > maxBytes) {
    pdfBytes = await renderPass(1050, 0.6);
  }

  const baseRaw =
    opts.name || items[0].file.name.replace(/\.[^.]+$/, "") || `past-exam-${items.length}-pages`;
  const cleanBase =
    baseRaw
      .replace(/\.pdf$/i, "")
      .replace(/[^a-z0-9._-]+/gi, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "past-exam-photos";
  const fileName = `${cleanBase}${items.length > 1 ? `-${items.length}pages` : ""}.pdf`;

  const stableCopy = new Uint8Array(pdfBytes.byteLength);
  stableCopy.set(pdfBytes);
  return new File([stableCopy], fileName, { type: "application/pdf" });
}
