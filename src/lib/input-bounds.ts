/**
 * A size ceiling for what a browser sends, checked before any schema walks it.
 *
 * Zod validates every element of an array even when the schema has `.max()`, so a few megabytes of
 * junk can make it build millions of error objects and run the server out of memory
 * (GHSA-mrhx-c7xc-m3w5). The ceilings are far above anything the app itself sends.
 */
export const MAX_ITEMS_PER_LIST = 20_000;
export const MAX_ITEMS_TOTAL = 200_000;

function childrenOf(node: object): unknown[] {
  if (Array.isArray(node)) return node;
  // File bytes are one value, not millions of items.
  if (ArrayBuffer.isView(node) || node instanceof ArrayBuffer) return [];
  if (node instanceof Map || node instanceof Set) return [...node.values()];
  if (typeof FormData !== "undefined" && node instanceof FormData) return [...node.values()];
  return Object.values(node);
}

export function isOversizedInput(value: unknown): boolean {
  let total = 0;
  const stack: unknown[] = [value];
  while (stack.length > 0) {
    const node = stack.pop();
    if (node === null || typeof node !== "object") continue;
    const children = childrenOf(node);
    total += children.length;
    // The total also ends a self-referencing structure, which the wire format allows.
    if (children.length > MAX_ITEMS_PER_LIST || total > MAX_ITEMS_TOTAL) return true;
    for (const child of children) stack.push(child);
  }
  return false;
}
