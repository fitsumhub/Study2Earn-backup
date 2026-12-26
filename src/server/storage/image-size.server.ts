/**
 * Width and height of a PNG, JPEG, GIF or WebP, read from its header. Used where sharp can't run
 * (Cloudflare Workers). Returns null when the bytes aren't a picture this understands.
 */
export function imageSize(b: Uint8Array): { width: number; height: number } | null {
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const text = (at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n));
  const size = (width: number, height: number) =>
    width > 0 && height > 0 ? { width, height } : null;

  if (b.length >= 24 && view.getUint32(0) === 0x89504e47 && text(12, 4) === "IHDR")
    return size(view.getUint32(16), view.getUint32(20));

  if (b.length >= 10 && text(0, 4) === "GIF8")
    return size(view.getUint16(6, true), view.getUint16(8, true));

  if (b.length >= 30 && text(0, 4) === "RIFF" && text(8, 4) === "WEBP") {
    const chunk = text(12, 4);
    if (chunk === "VP8 ")
      return size(view.getUint16(26, true) & 0x3fff, view.getUint16(28, true) & 0x3fff);
    if (chunk === "VP8L") {
      const bits = view.getUint32(21, true);
      return size((bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1);
    }
    if (chunk === "VP8X") {
      const uint24 = (at: number) => b[at] | (b[at + 1] << 8) | (b[at + 2] << 16);
      return size(uint24(24) + 1, uint24(27) + 1);
    }
    return null;
  }

  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    for (let i = 2; i + 9 <= b.length; ) {
      if (b[i] !== 0xff) return null;
      const marker = b[i + 1];
      if (marker === 0xff) i += 1;
      else if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) i += 2;
      // Start of frame (every SOF variant; C4, C8 and CC are other segments).
      else if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker))
        return size(view.getUint16(i + 7), view.getUint16(i + 5));
      else i += 2 + view.getUint16(i + 2);
    }
  }
  return null;
}
