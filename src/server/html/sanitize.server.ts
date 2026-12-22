/**
 * Server-side HTML sanitisation for rich-text article bodies (XSS defence).
 *
 * Everything that reaches `dangerouslySetInnerHTML` was produced by this function: an allow-list
 * of tags/attributes/schemes, no inline event handlers, no scripts/iframes/forms, no user-supplied
 * `id`s (DOM clobbering), and every external link gets rel="noopener noreferrer".
 */
import sanitizeHtml from "sanitize-html";
import { marked } from "marked";

import { htmlToText, slugify } from "../../lib/platform/text";

const ALLOWED_TAGS = [
  "h2",
  "h3",
  "h4",
  "p",
  "br",
  "hr",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "sup",
  "sub",
  "code",
  "pre",
  "blockquote",
  "ul",
  "ol",
  "li",
  "a",
  "img",
  "figure",
  "figcaption",
  "table",
  "thead",
  "tbody",
  "tr",
  "th",
  "td",
  "span",
];

function isExternal(href: string | undefined): boolean {
  return !!href && /^https?:\/\//i.test(href);
}

export function sanitizeArticleHtml(html: string, opts: { ugc?: boolean } = {}): string {
  const clean = sanitizeHtml(html, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: {
      a: ["href", "title", "target", "rel"],
      img: ["src", "alt", "title", "width", "height", "loading", "decoding"],
      th: ["colspan", "rowspan"],
      td: ["colspan", "rowspan"],
      "*": ["style"],
    },
    // Only text alignment may be styled inline (Tiptap's TextAlign writes it).
    allowedStyles: { "*": { "text-align": [/^(left|right|center|justify)$/] } },
    allowedSchemes: ["http", "https", "mailto", "tel"],
    allowedSchemesByTag: { img: ["http", "https"] },
    allowProtocolRelative: false,
    disallowedTagsMode: "discard",
    transformTags: {
      h1: "h2",
      b: "strong",
      a: (tagName, attribs) => {
        const out: Record<string, string> = { ...attribs };
        if (isExternal(out.href)) {
          out.target = "_blank";
          out.rel = opts.ugc ? "noopener noreferrer nofollow ugc" : "noopener noreferrer";
        } else {
          delete out.target;
          delete out.rel;
        }
        return { tagName, attribs: out };
      },
      img: (tagName, attribs) => ({
        tagName,
        attribs: { ...attribs, loading: "lazy", decoding: "async" },
      }),
    },
  });
  return addHeadingIds(clean).html;
}

export type TocItem = { id: string; text: string; level: 2 | 3 };

/** Adds stable, unique `id`s to h2/h3 (our own — never the author's) and returns the outline. */
export function addHeadingIds(html: string): { html: string; toc: TocItem[] } {
  const used = new Set<string>();
  const toc: TocItem[] = [];
  const out = html.replace(/<h([23])((?:\s[^>]*)?)>([\s\S]*?)<\/h\1>/g, (_m, lvl, attrs, inner) => {
    const text = htmlToText(inner);
    const base = slugify(text, 60) || `section-${toc.length + 1}`;
    let id = base;
    let n = 2;
    while (used.has(id)) id = `${base}-${n++}`;
    used.add(id);
    toc.push({ id, text, level: Number(lvl) as 2 | 3 });
    // `attrs` can only be the allow-listed style="text-align:…" after sanitisation.
    return `<h${lvl} id="${id}"${attrs}>${inner}</h${lvl}>`;
  });
  return { html: out, toc };
}

export function tocFromHtml(html: string): TocItem[] {
  const toc: TocItem[] = [];
  const re = /<h([23]) id="([^"]+)"[^>]*>([\s\S]*?)<\/h\1>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)))
    toc.push({ id: m[2], text: htmlToText(m[3]), level: Number(m[1]) as 2 | 3 });
  return toc;
}

/** Markdown (the prototype's post format) → sanitised HTML. */
export function markdownToHtml(markdown: string, opts: { ugc?: boolean } = {}): string {
  const raw = marked.parse(markdown, { async: false, gfm: true, breaks: false }) as string;
  return sanitizeArticleHtml(raw, opts);
}

/** Single-line plain text (titles, names): strips every tag and control character. */
export function plainText(input: string, max = 500): string {
  return (
    sanitizeHtml(String(input ?? ""), { allowedTags: [], allowedAttributes: {} })
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, max)
  );
}

/** Multi-line plain text (comments, descriptions): keeps newlines, strips tags/control chars. */
export function plainMultiline(input: string, max = 5000): string {
  return (
    sanitizeHtml(String(input ?? ""), { allowedTags: [], allowedAttributes: {} })
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
      .replace(/\r\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
      .slice(0, max)
  );
}
