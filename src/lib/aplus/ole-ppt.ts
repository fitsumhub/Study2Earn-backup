/**
 * Pure TypeScript reader for legacy binary PowerPoint 97–2003 (.ppt) files
 * stored as Microsoft OLE2 Compound File Binary (CFB) containers.
 *
 * Parses:
 *  - CFB v3 (512-byte sectors) and v4 (4096-byte sectors), DIFAT, FAT, MiniFAT, MiniStream
 *  - Current User → UserEditAtom → PersistDirectoryAtom chain (resolves latest edit only)
 *  - DocumentContainer → SlideListWithTextContainer (slides + notes, skipping masters)
 *  - SlideContainer / DrawingContainer shapes (including grouped shapes / legacy tables)
 *  - NotesContainer linked via SlideAtom.notesIdRef
 *  - Encryption detection (CurrentUserAtom headerToken / EncryptedSummary stream)
 *  - TextCharsAtom (UTF-16LE, incl. Ethiopic/Amharic) and TextBytesAtom (Windows-1252)
 *
 * Zero dependencies — runs identically in browsers and Node.
 */

const OLE_SIG = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const ENDOFCHAIN = 0xfffffffe;
const MAXREGSECT = 0xfffffffa;

// MS-PPT record types
const RT_DOCUMENT = 0x03e8;
const RT_SLIDE = 0x03ee;
const RT_SLIDE_ATOM = 0x03ef;
const RT_NOTES = 0x03f0;
const RT_NOTES_ATOM = 0x03f1;
const RT_SLIDE_PERSIST_ATOM = 0x03f3;
const RT_DRAWING = 0x040c;
const RT_TEXT_HEADER_ATOM = 0x0f9f;
const RT_TEXT_CHARS_ATOM = 0x0fa0;
const RT_TEXT_BYTES_ATOM = 0x0fa8;
const RT_CSTRING = 0x0fba;
const RT_SLIDE_LIST_WITH_TEXT = 0x0ff0;
const RT_USER_EDIT_ATOM = 0x0ff5;
const RT_CURRENT_USER_ATOM = 0x0ff6;
const RT_PERSIST_DIRECTORY_ATOM = 0x1772;
const RT_CRYPT_SESSION10 = 0x2f14;

// OfficeArt / Escher record types
const ESCHER_DG_CONTAINER = 0xf002;
const ESCHER_SPGR_CONTAINER = 0xf003;
const ESCHER_SP_CONTAINER = 0xf004;
const ESCHER_OPT = 0xf00b;
const ESCHER_CLIENT_TEXTBOX = 0xf00d;

// CurrentUserAtom encryption header tokens
const TOKEN_ENCRYPTED = 0xf3d1c4df;

const MAX_CHAIN_STEPS = 250_000;
const MAX_DIR_ENTRIES = 10_000;

export interface LegacyPptResult {
  text: string;
  slideCount: number;
  /** True only when Current User / PersistDirectory was missing and raw record scan was used. */
  approximate: boolean;
  encrypted: boolean;
  warnings: string[];
}

interface CfbEntry {
  name: string;
  type: number; // 0 empty, 1 storage, 2 stream, 5 root
  startSector: number;
  size: number;
}

class CfbReader {
  private readonly bytes: Uint8Array;
  private readonly view: DataView;
  private readonly sectorSize: number;
  private readonly miniSectorSize: number;
  private readonly miniCutoff: number;
  private readonly fat: number[];
  private readonly miniFat: number[];
  private readonly entries: CfbEntry[];
  private readonly miniStream: Uint8Array;

  constructor(bytes: Uint8Array) {
    this.bytes = bytes;
    if (bytes.length < 512) throw new Error("OLE file is truncated.");
    for (let i = 0; i < OLE_SIG.length; i++) {
      if (bytes[i] !== OLE_SIG[i]) throw new Error("Not an OLE2 compound file.");
    }
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

    const sectorShift = this.view.getUint16(0x1e, true);
    if (sectorShift !== 9 && sectorShift !== 12) {
      throw new Error(`Unsupported CFB sector shift: ${sectorShift}`);
    }
    this.sectorSize = 1 << sectorShift;
    const miniShift = this.view.getUint16(0x20, true);
    this.miniSectorSize = miniShift >= 4 && miniShift <= 10 ? 1 << miniShift : 64;
    const numFatSectors = this.view.getUint32(0x2c, true);
    const firstDirSector = this.view.getUint32(0x30, true);
    this.miniCutoff = this.view.getUint32(0x38, true) || 4096;
    const firstMiniFatSector = this.view.getUint32(0x3c, true);
    const numMiniFatSectors = this.view.getUint32(0x40, true);
    const firstDifatSector = this.view.getUint32(0x44, true);
    const numDifatSectors = this.view.getUint32(0x48, true);

    const maxSectors = Math.floor((bytes.length - 512) / this.sectorSize) + 2;

    // 1. Collect FAT sector indices from header (109 entries) + DIFAT chain.
    const fatSectorIds: number[] = [];
    for (let i = 0; i < 109; i++) {
      const sid = this.view.getUint32(0x4c + i * 4, true);
      if (sid <= MAXREGSECT) fatSectorIds.push(sid);
    }
    let difatSid = firstDifatSector;
    const seenDifat = new Set<number>();
    const perDifat = this.sectorSize / 4 - 1;
    for (
      let d = 0;
      d < numDifatSectors && difatSid <= MAXREGSECT && !seenDifat.has(difatSid);
      d++
    ) {
      seenDifat.add(difatSid);
      const off = this.sectorOffset(difatSid);
      if (off + this.sectorSize > bytes.length) break;
      for (let i = 0; i < perDifat; i++) {
        const sid = this.view.getUint32(off + i * 4, true);
        if (sid <= MAXREGSECT) fatSectorIds.push(sid);
      }
      difatSid = this.view.getUint32(off + perDifat * 4, true);
    }

    // 2. Build FAT table.
    this.fat = [];
    const entriesPerSector = this.sectorSize / 4;
    const fatLimit = Math.min(
      fatSectorIds.length,
      numFatSectors || fatSectorIds.length,
      maxSectors,
    );
    for (let i = 0; i < fatLimit; i++) {
      const off = this.sectorOffset(fatSectorIds[i]);
      if (off < 0 || off + this.sectorSize > bytes.length) continue;
      for (let j = 0; j < entriesPerSector; j++) {
        this.fat.push(this.view.getUint32(off + j * 4, true));
      }
    }

    // 3. Read Directory stream.
    const dirBytes = this.readFatChain(firstDirSector, bytes.length);
    this.entries = [];
    const dirCount = Math.min(Math.floor(dirBytes.length / 128), MAX_DIR_ENTRIES);
    const dirView = new DataView(dirBytes.buffer, dirBytes.byteOffset, dirBytes.byteLength);
    for (let i = 0; i < dirCount; i++) {
      const base = i * 128;
      const type = dirBytes[base + 0x42];
      const nameLen = dirView.getUint16(base + 0x40, true);
      if (type === 0 || nameLen < 2 || nameLen > 64) continue;
      let name = "";
      for (let c = 0; c + 1 < nameLen - 2; c += 2) {
        name += String.fromCharCode(dirView.getUint16(base + c, true));
      }
      if (nameLen >= 2) {
        const lastCode = dirView.getUint16(base + nameLen - 2, true);
        if (lastCode !== 0) name += String.fromCharCode(lastCode);
      }
      const startSector = dirView.getUint32(base + 0x74, true);
      const sizeLo = dirView.getUint32(base + 0x78, true);
      const sizeHi = sectorShift === 12 ? dirView.getUint32(base + 0x7c, true) : 0;
      const size = sizeHi > 0 ? bytes.length : sizeLo;
      this.entries.push({ name, type, startSector, size });
    }

    // 4. Read MiniFAT and root MiniStream.
    this.miniFat = [];
    if (firstMiniFatSector <= MAXREGSECT && numMiniFatSectors > 0) {
      const mfBytes = this.readFatChain(firstMiniFatSector, numMiniFatSectors * this.sectorSize);
      const mfView = new DataView(mfBytes.buffer, mfBytes.byteOffset, mfBytes.byteLength);
      const count = Math.floor(mfBytes.length / 4);
      for (let i = 0; i < count; i++) this.miniFat.push(mfView.getUint32(i * 4, true));
    }
    const root = this.entries.find((e) => e.type === 5);
    this.miniStream =
      root && root.startSector <= MAXREGSECT && root.size > 0
        ? this.readFatChain(root.startSector, root.size)
        : new Uint8Array(0);
  }

  private sectorOffset(sid: number): number {
    // CFB v3 headers occupy 512 bytes; v4 headers occupy 4096 bytes (sectorSize).
    return (sid + 1) * this.sectorSize;
  }

  private readFatChain(startSector: number, expectedSize: number): Uint8Array {
    if (startSector > MAXREGSECT || expectedSize <= 0) return new Uint8Array(0);
    const maxBytes = Math.min(expectedSize, this.bytes.length);
    const chunks: Uint8Array[] = [];
    const seen = new Set<number>();
    let total = 0;
    let sid = startSector;
    let steps = 0;
    while (sid <= MAXREGSECT && sid !== ENDOFCHAIN && steps++ < MAX_CHAIN_STEPS) {
      if (seen.has(sid)) break;
      seen.add(sid);
      const off = this.sectorOffset(sid);
      if (off < 0 || off >= this.bytes.length) break;
      const end = Math.min(off + this.sectorSize, this.bytes.length);
      const chunk = this.bytes.subarray(off, end);
      chunks.push(chunk);
      total += chunk.length;
      if (total >= maxBytes) break;
      if (sid >= this.fat.length) break;
      sid = this.fat[sid];
    }
    const out = new Uint8Array(Math.min(total, maxBytes));
    let pos = 0;
    for (const c of chunks) {
      const copyLen = Math.min(c.length, out.length - pos);
      if (copyLen <= 0) break;
      out.set(c.subarray(0, copyLen), pos);
      pos += copyLen;
    }
    return out;
  }

  private readMiniChain(startSector: number, expectedSize: number): Uint8Array {
    if (startSector > MAXREGSECT || expectedSize <= 0 || this.miniStream.length === 0) {
      return new Uint8Array(0);
    }
    const maxBytes = Math.min(expectedSize, this.miniStream.length);
    const chunks: Uint8Array[] = [];
    const seen = new Set<number>();
    let total = 0;
    let sid = startSector;
    let steps = 0;
    while (sid <= MAXREGSECT && sid !== ENDOFCHAIN && steps++ < MAX_CHAIN_STEPS) {
      if (seen.has(sid)) break;
      seen.add(sid);
      const off = sid * this.miniSectorSize;
      if (off < 0 || off >= this.miniStream.length) break;
      const end = Math.min(off + this.miniSectorSize, this.miniStream.length);
      const chunk = this.miniStream.subarray(off, end);
      chunks.push(chunk);
      total += chunk.length;
      if (total >= maxBytes) break;
      if (sid >= this.miniFat.length) break;
      sid = this.miniFat[sid];
    }
    const out = new Uint8Array(Math.min(total, maxBytes));
    let pos = 0;
    for (const c of chunks) {
      const copyLen = Math.min(c.length, out.length - pos);
      if (copyLen <= 0) break;
      out.set(c.subarray(0, copyLen), pos);
      pos += copyLen;
    }
    return out;
  }

  hasStream(name: string): boolean {
    const target = name.toLowerCase();
    return this.entries.some((e) => e.type === 2 && e.name.toLowerCase() === target);
  }

  getStream(name: string): Uint8Array | null {
    const target = name.toLowerCase();
    const entry = this.entries.find((e) => e.type === 2 && e.name.toLowerCase() === target);
    if (!entry) return null;
    if (entry.size === 0) return new Uint8Array(0);
    if (entry.size < this.miniCutoff && this.miniStream.length > 0 && this.miniFat.length > 0) {
      const mini = this.readMiniChain(entry.startSector, entry.size);
      if (mini.length > 0) return mini;
    }
    return this.readFatChain(entry.startSector, entry.size);
  }
}

interface RecordHeader {
  ver: number;
  inst: number;
  type: number;
  len: number;
  start: number;
  bodyStart: number;
  end: number;
}

function readHeader(
  bytes: Uint8Array,
  view: DataView,
  offset: number,
  limit = bytes.length,
): RecordHeader | null {
  if (offset < 0 || offset + 8 > limit || offset + 8 > bytes.length) return null;
  const verAndInst = view.getUint16(offset, true);
  const type = view.getUint16(offset + 2, true);
  const len = view.getUint32(offset + 4, true);
  const bodyStart = offset + 8;
  const end = bodyStart + len;
  if (end > limit || end < bodyStart) return null;
  return {
    ver: verAndInst & 0x0f,
    inst: verAndInst >>> 4,
    type,
    len,
    start: offset,
    bodyStart,
    end,
  };
}

let win1252Decoder: TextDecoder | null | undefined;
function decodeWin1252(bytes: Uint8Array): string {
  if (win1252Decoder === undefined) {
    try {
      win1252Decoder = new TextDecoder("windows-1252");
    } catch {
      try {
        win1252Decoder = new TextDecoder("latin1");
      } catch {
        win1252Decoder = null;
      }
    }
  }
  if (win1252Decoder) return win1252Decoder.decode(bytes);
  let out = "";
  for (let i = 0; i < bytes.length; i++) out += String.fromCharCode(bytes[i]);
  return out;
}

function decodeUtf16Le(bytes: Uint8Array): string {
  const evenLen = bytes.length & ~1;
  if (evenLen <= 0) return "";
  try {
    return new TextDecoder("utf-16le").decode(bytes.subarray(0, evenLen));
  } catch {
    let out = "";
    for (let i = 0; i + 1 < evenLen; i += 2) {
      out += String.fromCharCode(bytes[i] | (bytes[i + 1] << 8));
    }
    return out;
  }
}

function cleanPptText(raw: string): string {
  return raw
    .split("\0")
    .join("")
    .replace(/\r\n?/g, "\n")
    .split("\v")
    .join("\n")
    .split("\f")
    .join("\n")
    .replace(/[ \t]+/g, " ")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && l !== "*")
    .join("\n")
    .trim();
}

function isMasterPlaceholder(text: string): boolean {
  return /^(?:click to edit master (?:title|text|subtitle) style|click to add (?:title|subtitle|text|notes)|first level|second level|third level|fourth level|fifth level|\*)$/i.test(
    text.trim(),
  );
}

function isStandaloneSlideNumber(text: string): boolean {
  return /^\d{1,4}$/.test(text.trim());
}

/** Build persistId → latest byte offset map by walking newest UserEditAtom backwards. */
function buildPersistMap(
  docBytes: Uint8Array,
  docView: DataView,
  currentUserBytes: Uint8Array | null,
): { map: Map<number, number>; docPersistId: number | null; encrypted: boolean } {
  const map = new Map<number, number>();
  let docPersistId: number | null = null;
  let offsetToCurrentEdit = -1;

  if (currentUserBytes && currentUserBytes.length >= 20) {
    const cuView = new DataView(
      currentUserBytes.buffer,
      currentUserBytes.byteOffset,
      currentUserBytes.byteLength,
    );
    const hdr = readHeader(currentUserBytes, cuView, 0);
    if (hdr && hdr.type === RT_CURRENT_USER_ATOM && hdr.len >= 12) {
      const token = cuView.getUint32(hdr.bodyStart + 4, true);
      if (token === TOKEN_ENCRYPTED) return { map, docPersistId, encrypted: true };
      offsetToCurrentEdit = cuView.getUint32(hdr.bodyStart + 8, true);
    }
  }

  if (offsetToCurrentEdit < 0 || offsetToCurrentEdit >= docBytes.length) {
    return { map, docPersistId, encrypted: false };
  }

  const seenEdits = new Set<number>();
  let editOff = offsetToCurrentEdit;
  for (let depth = 0; depth < 256 && editOff > 0 && !seenEdits.has(editOff); depth++) {
    seenEdits.add(editOff);
    const edit = readHeader(docBytes, docView, editOff);
    if (!edit || edit.type !== RT_USER_EDIT_ATOM || edit.len < 20) break;
    const offsetLastEdit = docView.getUint32(edit.bodyStart + 8, true);
    const offsetPersistDir = docView.getUint32(edit.bodyStart + 12, true);
    if (docPersistId === null) {
      docPersistId = docView.getUint32(edit.bodyStart + 16, true);
    }
    const pdir = readHeader(docBytes, docView, offsetPersistDir);
    if (pdir && pdir.type === RT_PERSIST_DIRECTORY_ATOM) {
      let pos = pdir.bodyStart;
      while (pos + 4 <= pdir.end) {
        const entryHdr = docView.getUint32(pos, true);
        pos += 4;
        const basePersistId = entryHdr & 0x000fffff;
        const count = entryHdr >>> 20;
        if (count === 0 || pos + count * 4 > pdir.end) break;
        for (let i = 0; i < count; i++) {
          const id = basePersistId + i;
          const off = docView.getUint32(pos + i * 4, true);
          // Newest edit wins — do not overwrite an already-mapped persistId.
          if (!map.has(id) && off < docBytes.length) map.set(id, off);
        }
        pos += count * 4;
      }
    }
    editOff = offsetLastEdit;
  }

  return { map, docPersistId, encrypted: false };
}

interface TextBlock {
  textType: number | null;
  text: string;
}

/** Extract text blocks from a ClientTextbox or container slice (preserves TextHeaderAtom type). */
function readTextBlocks(
  bytes: Uint8Array,
  view: DataView,
  start: number,
  end: number,
): TextBlock[] {
  const blocks: TextBlock[] = [];
  let textType: number | null = null;
  let pos = start;
  while (pos < end) {
    const hdr = readHeader(bytes, view, pos, end);
    if (!hdr) break;
    if (hdr.type === RT_TEXT_HEADER_ATOM && hdr.len >= 4) {
      textType = view.getUint32(hdr.bodyStart, true);
    } else if (hdr.type === RT_TEXT_CHARS_ATOM) {
      const text = cleanPptText(decodeUtf16Le(bytes.subarray(hdr.bodyStart, hdr.end)));
      if (text) blocks.push({ textType, text });
    } else if (hdr.type === RT_TEXT_BYTES_ATOM) {
      const text = cleanPptText(decodeWin1252(bytes.subarray(hdr.bodyStart, hdr.end)));
      if (text) blocks.push({ textType, text });
    } else if (hdr.type === RT_CSTRING) {
      const text = cleanPptText(decodeUtf16Le(bytes.subarray(hdr.bodyStart, hdr.end)));
      if (text) blocks.push({ textType, text });
    }
    pos = hdr.end;
  }
  return blocks;
}

/** Check EscherOpt properties for picture alt text (`wzDescription`, propId 0x0381). */
function readShapeAltText(bytes: Uint8Array, view: DataView, start: number, end: number): string {
  if (start + 6 > end) return "";
  const hdr = readHeader(bytes, view, start, end);
  if (!hdr || hdr.type !== ESCHER_OPT) return "";
  const propCount = hdr.inst;
  const fixedEnd = hdr.bodyStart + propCount * 6;
  if (fixedEnd > hdr.end) return "";
  let complexCursor = fixedEnd;
  for (let i = 0; i < propCount; i++) {
    const off = hdr.bodyStart + i * 6;
    const idWord = view.getUint16(off, true);
    const propId = idWord & 0x3fff;
    const isComplex = (idWord & 0x8000) !== 0;
    const val = view.getUint32(off + 2, true);
    if (isComplex) {
      if (propId === 0x0381 && val > 0 && complexCursor + val <= hdr.end) {
        return cleanPptText(decodeUtf16Le(bytes.subarray(complexCursor, complexCursor + val)));
      }
      complexCursor += val;
    }
  }
  return "";
}

/** Recursively extract text blocks & image alt text from a Drawing/Escher container. */
function walkDrawingContainer(
  bytes: Uint8Array,
  view: DataView,
  start: number,
  end: number,
  blocks: TextBlock[],
  depth = 0,
): void {
  if (depth > 24) return;
  let pos = start;
  while (pos < end) {
    const hdr = readHeader(bytes, view, pos, end);
    if (!hdr) break;
    if (hdr.type === ESCHER_CLIENT_TEXTBOX) {
      blocks.push(...readTextBlocks(bytes, view, hdr.bodyStart, hdr.end));
    } else if (hdr.type === ESCHER_OPT) {
      const alt = readShapeAltText(bytes, view, hdr.start, hdr.end);
      if (alt) blocks.push({ textType: 4, text: `[Image: ${alt}]` });
    } else if (
      hdr.type === RT_DRAWING ||
      hdr.type === ESCHER_DG_CONTAINER ||
      hdr.type === ESCHER_SPGR_CONTAINER ||
      hdr.type === ESCHER_SP_CONTAINER ||
      hdr.ver === 0x0f
    ) {
      walkDrawingContainer(bytes, view, hdr.bodyStart, hdr.end, blocks, depth + 1);
    }
    pos = hdr.end;
  }
}

interface ParsedSlide {
  persistIdRef: number;
  slideId: number;
  notesIdRef: number;
  title: string;
  body: string[];
  notes: string[];
}

const normKey = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();

function addUniqueLines(target: string[], seen: Set<string>, text: string, filterNumbers: boolean) {
  for (const rawLine of text.split("\n")) {
    const line = rawLine.trim();
    if (!line || isMasterPlaceholder(line)) continue;
    if (filterNumbers && isStandaloneSlideNumber(line)) continue;
    const key = normKey(line);
    if (key && !seen.has(key)) {
      seen.add(key);
      target.push(line);
    }
  }
}

function readSlideAtomNotesId(
  bytes: Uint8Array,
  view: DataView,
  containerStart: number,
  containerEnd: number,
): number {
  let pos = containerStart;
  while (pos < containerEnd) {
    const hdr = readHeader(bytes, view, pos, containerEnd);
    if (!hdr) break;
    if (hdr.type === RT_SLIDE_ATOM && hdr.len >= 20) {
      return view.getUint32(hdr.bodyStart + 16, true);
    }
    pos = hdr.end;
  }
  return 0;
}

function readNotesAtomSlideId(
  bytes: Uint8Array,
  view: DataView,
  containerStart: number,
  containerEnd: number,
): number {
  let pos = containerStart;
  while (pos < containerEnd) {
    const hdr = readHeader(bytes, view, pos, containerEnd);
    if (!hdr) break;
    if (hdr.type === RT_NOTES_ATOM && hdr.len >= 4) {
      return view.getUint32(hdr.bodyStart, true);
    }
    pos = hdr.end;
  }
  return 0;
}

function collectContainerText(
  bytes: Uint8Array,
  view: DataView,
  start: number,
  end: number,
): TextBlock[] {
  const blocks: TextBlock[] = [];
  let pos = start;
  while (pos < end) {
    const hdr = readHeader(bytes, view, pos, end);
    if (!hdr) break;
    if (hdr.type === RT_DRAWING) {
      walkDrawingContainer(bytes, view, hdr.bodyStart, hdr.end, blocks);
    }
    pos = hdr.end;
  }
  return blocks;
}

function parseSlideListEntries(
  bytes: Uint8Array,
  view: DataView,
  start: number,
  end: number,
): Array<{ persistIdRef: number; slideId: number; blocks: TextBlock[] }> {
  const out: Array<{ persistIdRef: number; slideId: number; blocks: TextBlock[] }> = [];
  let current: { persistIdRef: number; slideId: number; blocks: TextBlock[] } | null = null;
  let textType: number | null = null;
  let pos = start;
  while (pos < end) {
    const hdr = readHeader(bytes, view, pos, end);
    if (!hdr) break;
    if (hdr.type === RT_SLIDE_PERSIST_ATOM && hdr.len >= 16) {
      if (current) out.push(current);
      const persistIdRef = view.getUint32(hdr.bodyStart, true);
      const slideId = view.getUint32(hdr.bodyStart + 12, true);
      current = { persistIdRef, slideId, blocks: [] };
      textType = null;
    } else if (current) {
      if (hdr.type === RT_TEXT_HEADER_ATOM && hdr.len >= 4) {
        textType = view.getUint32(hdr.bodyStart, true);
      } else if (hdr.type === RT_TEXT_CHARS_ATOM) {
        const text = cleanPptText(decodeUtf16Le(bytes.subarray(hdr.bodyStart, hdr.end)));
        if (text) current.blocks.push({ textType, text });
      } else if (hdr.type === RT_TEXT_BYTES_ATOM) {
        const text = cleanPptText(decodeWin1252(bytes.subarray(hdr.bodyStart, hdr.end)));
        if (text) current.blocks.push({ textType, text });
      }
    }
    pos = hdr.end;
  }
  if (current) out.push(current);
  return out;
}

function applyBlocksToSlide(slide: ParsedSlide, blocks: TextBlock[], seen: Set<string>): void {
  for (const b of blocks) {
    const isTitle = b.textType === 0 || b.textType === 6;
    if (isTitle) {
      const cleanedLines = b.text
        .split("\n")
        .map((l) => l.trim())
        .filter((l) => l && !isMasterPlaceholder(l));
      for (const l of cleanedLines) {
        const key = normKey(l);
        if (!seen.has(key)) {
          seen.add(key);
          slide.title = slide.title ? `${slide.title} ${l}` : l;
        }
      }
    } else {
      addUniqueLines(slide.body, seen, b.text, false);
    }
  }
}

function hasEncryptedMarker(bytes: Uint8Array, view: DataView): boolean {
  let pos = 0;
  while (pos < bytes.length) {
    const hdr = readHeader(bytes, view, pos, bytes.length);
    if (!hdr) break;
    if (hdr.type === RT_CRYPT_SESSION10) return true;
    pos = hdr.end;
  }
  return false;
}

function formatSlides(slides: ParsedSlide[]): string {
  const total = slides.length;
  return slides
    .map((s, i) => {
      const lines: string[] = [];
      if (s.title) lines.push(s.title);
      for (const b of s.body) lines.push(b);
      const noteText = s.notes.join(" ").trim();
      if (noteText) lines.push(`Speaker notes: ${noteText}`);
      return `--- [Slide ${i + 1} of ${total}] ---\n${lines.join("\n")}`;
    })
    .join("\n\n");
}

/**
 * Parse a legacy binary .ppt (OLE2 CFB) buffer into slide-structured text.
 * Returns null if the buffer has no readable PowerPoint structure (so caller may fall back).
 */
export function extractLegacyPpt(buffer: Uint8Array): LegacyPptResult | null {
  const cfb = new CfbReader(buffer);

  // Encrypted Office 97–2003 presentation detection.
  if (cfb.hasStream("EncryptedSummary")) {
    return { text: "", slideCount: 0, approximate: false, encrypted: true, warnings: [] };
  }

  const docStream = cfb.getStream("PowerPoint Document");
  if (!docStream || docStream.length < 16) return null;
  const docView = new DataView(docStream.buffer, docStream.byteOffset, docStream.byteLength);

  if (hasEncryptedMarker(docStream, docView)) {
    return { text: "", slideCount: 0, approximate: false, encrypted: true, warnings: [] };
  }

  const currentUser = cfb.getStream("Current User");
  const {
    map: persistMap,
    docPersistId,
    encrypted,
  } = buildPersistMap(docStream, docView, currentUser);
  if (encrypted) {
    return { text: "", slideCount: 0, approximate: false, encrypted: true, warnings: [] };
  }

  // Primary structured path: DocumentContainer via Current User → UserEditAtom → PersistDirectory.
  if (docPersistId !== null && persistMap.has(docPersistId)) {
    const docOff = persistMap.get(docPersistId)!;
    const docHdr = readHeader(docStream, docView, docOff);
    if (docHdr && docHdr.type === RT_DOCUMENT) {
      const slideListEntries: Array<{
        persistIdRef: number;
        slideId: number;
        blocks: TextBlock[];
      }> = [];
      const noteListEntries: Array<{ persistIdRef: number; slideId: number; blocks: TextBlock[] }> =
        [];

      let pos = docHdr.bodyStart;
      while (pos < docHdr.end) {
        const hdr = readHeader(docStream, docView, pos, docHdr.end);
        if (!hdr) break;
        if (hdr.type === RT_SLIDE_LIST_WITH_TEXT) {
          if (hdr.inst === 0) {
            slideListEntries.push(
              ...parseSlideListEntries(docStream, docView, hdr.bodyStart, hdr.end),
            );
          } else if (hdr.inst === 2) {
            noteListEntries.push(
              ...parseSlideListEntries(docStream, docView, hdr.bodyStart, hdr.end),
            );
          }
          // inst === 1 are Master slides — skip boilerplate.
        }
        pos = hdr.end;
      }

      // Collect speaker notes keyed by slideId from SlideListWithText(inst=2) and NotesContainer.
      const notesBySlideId = new Map<number, string[]>();
      const notesSeenBySlideId = new Map<number, Set<string>>();
      const pushNotes = (slideId: number, blocks: TextBlock[]) => {
        if (!slideId) return;
        const target = notesBySlideId.get(slideId) ?? [];
        const seen = notesSeenBySlideId.get(slideId) ?? new Set<string>();
        for (const b of blocks) addUniqueLines(target, seen, b.text, true);
        if (target.length) {
          notesBySlideId.set(slideId, target);
          notesSeenBySlideId.set(slideId, seen);
        }
      };
      for (const n of noteListEntries) {
        const nOff = persistMap.get(n.persistIdRef);
        const nHdr = nOff !== undefined ? readHeader(docStream, docView, nOff) : null;
        if (nHdr && nHdr.type === RT_NOTES) {
          const linkedSlideId =
            readNotesAtomSlideId(docStream, docView, nHdr.bodyStart, nHdr.end) || n.slideId;
          pushNotes(linkedSlideId, n.blocks);
          pushNotes(
            linkedSlideId,
            collectContainerText(docStream, docView, nHdr.bodyStart, nHdr.end),
          );
        } else {
          pushNotes(n.slideId, n.blocks);
        }
      }

      // Also scan any NotesContainer present directly in persistMap (in case inst=2 omitted it).
      for (const [, off] of persistMap) {
        const hdr = readHeader(docStream, docView, off);
        if (hdr && hdr.type === RT_NOTES) {
          const linkedSlideId = readNotesAtomSlideId(docStream, docView, hdr.bodyStart, hdr.end);
          if (linkedSlideId && !notesBySlideId.has(linkedSlideId)) {
            pushNotes(
              linkedSlideId,
              collectContainerText(docStream, docView, hdr.bodyStart, hdr.end),
            );
          }
        }
      }

      const slides: ParsedSlide[] = [];
      for (const entry of slideListEntries) {
        const slide: ParsedSlide = {
          persistIdRef: entry.persistIdRef,
          slideId: entry.slideId,
          notesIdRef: 0,
          title: "",
          body: [],
          notes: [],
        };
        const seen = new Set<string>();
        applyBlocksToSlide(slide, entry.blocks, seen);

        const sOff = persistMap.get(entry.persistIdRef);
        if (sOff !== undefined) {
          const sHdr = readHeader(docStream, docView, sOff);
          if (sHdr && sHdr.type === RT_SLIDE) {
            slide.notesIdRef = readSlideAtomNotesId(docStream, docView, sHdr.bodyStart, sHdr.end);
            // Recover text from grouped shapes, auto-shapes, legacy tables, and picture alt text.
            applyBlocksToSlide(
              slide,
              collectContainerText(docStream, docView, sHdr.bodyStart, sHdr.end),
              seen,
            );
          }
        }
        const notes = notesBySlideId.get(slide.slideId) ?? notesBySlideId.get(slide.notesIdRef);
        if (notes?.length) slide.notes = notes;
        slides.push(slide);
      }

      // If DocumentContainer had slides with actual content, return clean full-fidelity result.
      const nonEmpty = slides.some((s) => s.title || s.body.length > 0 || s.notes.length > 0);
      if (slides.length > 0 && nonEmpty) {
        return {
          text: formatSlides(slides),
          slideCount: slides.length,
          approximate: false,
          encrypted: false,
          warnings: [],
        };
      }
    }
  }

  // Secondary fallback: linear scan of top-level SlideContainer / DocumentContainer records
  // when Current User or PersistDirectory is missing or damaged.
  const scannedSlides: ParsedSlide[] = [];
  const scannedNotes = new Map<number, string[]>();
  const scannedNotesSeen = new Map<number, Set<string>>();
  let pos = 0;
  while (pos < docStream.length) {
    const hdr = readHeader(docStream, docView, pos, docStream.length);
    if (!hdr) break;
    if (hdr.type === RT_DOCUMENT) {
      let inner = hdr.bodyStart;
      while (inner < hdr.end) {
        const ih = readHeader(docStream, docView, inner, hdr.end);
        if (!ih) break;
        if (ih.type === RT_SLIDE_LIST_WITH_TEXT && ih.inst === 0) {
          for (const e of parseSlideListEntries(docStream, docView, ih.bodyStart, ih.end)) {
            const slide: ParsedSlide = {
              persistIdRef: e.persistIdRef,
              slideId: e.slideId,
              notesIdRef: 0,
              title: "",
              body: [],
              notes: [],
            };
            applyBlocksToSlide(slide, e.blocks, new Set<string>());
            if (slide.title || slide.body.length) scannedSlides.push(slide);
          }
        }
        inner = ih.end;
      }
    } else if (hdr.type === RT_SLIDE) {
      const slide: ParsedSlide = {
        persistIdRef: 0,
        slideId: 0,
        notesIdRef: readSlideAtomNotesId(docStream, docView, hdr.bodyStart, hdr.end),
        title: "",
        body: [],
        notes: [],
      };
      applyBlocksToSlide(
        slide,
        collectContainerText(docStream, docView, hdr.bodyStart, hdr.end),
        new Set<string>(),
      );
      if (slide.title || slide.body.length) scannedSlides.push(slide);
    } else if (hdr.type === RT_NOTES) {
      const sid = readNotesAtomSlideId(docStream, docView, hdr.bodyStart, hdr.end);
      if (sid) {
        const list = scannedNotes.get(sid) ?? [];
        const seen = scannedNotesSeen.get(sid) ?? new Set<string>();
        for (const b of collectContainerText(docStream, docView, hdr.bodyStart, hdr.end)) {
          addUniqueLines(list, seen, b.text, true);
        }
        if (list.length) {
          scannedNotes.set(sid, list);
          scannedNotesSeen.set(sid, seen);
        }
      }
    }
    pos = hdr.end;
  }

  if (scannedSlides.length > 0) {
    // Only deduplicate if both DocumentContainer and SlideContainer emitted the same slide order.
    const unique: ParsedSlide[] = [];
    const seenSig = new Set<string>();
    for (const s of scannedSlides) {
      const sig = normKey(`${s.title}\n${s.body.join("\n")}`);
      if (!sig || seenSig.has(sig)) continue;
      seenSig.add(sig);
      const n = scannedNotes.get(s.slideId) ?? scannedNotes.get(s.notesIdRef);
      if (n?.length) s.notes = n;
      unique.push(s);
    }
    if (unique.length > 0) {
      return {
        text: formatSlides(unique),
        slideCount: unique.length,
        approximate: true,
        encrypted: false,
        warnings: [
          "This PPT file had an incomplete edit index; slide text was recovered by scanning its records.",
        ],
      };
    }
  }

  return null;
}
