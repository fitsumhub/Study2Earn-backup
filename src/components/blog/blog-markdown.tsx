import { Fragment, type ReactNode } from "react";

import { cn, safeHref } from "@/lib/utils";

export type Heading = { id: string; text: string; level: 2 | 3 };

const slug = (t: string) =>
  t
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/** Headings (##, ###) for the table of contents. */
export function extractHeadings(md: string): Heading[] {
  return md
    .split("\n")
    .map((l) => /^(#{2,3})\s+(.+?)\s*$/.exec(l))
    .filter((m): m is RegExpExecArray => !!m)
    .map((m) => ({
      id: slug(m[2]),
      text: m[2].replace(/[*_`]/g, ""),
      level: m[1].length as 2 | 3,
    }));
}

/** **bold**, *italic*, `code`, [text](url), ![alt](url) — rendered as React nodes (no raw HTML). */
function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re =
    /(!\[([^\]]*)\]\(([^)\s]+)\))|(\[([^\]]+)\]\(([^)\s]+)\))|(\*\*([^*]+)\*\*)|(\*([^*]+)\*)|(`([^`]+)`)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const key = `i${i++}`;
    if (m[1]) {
      out.push(
        <img
          key={key}
          src={safeHref(m[3])}
          alt={m[2]}
          loading="lazy"
          className="my-4 w-full rounded-xl border border-slate-200 dark:border-slate-800"
        />,
      );
    } else if (m[4]) {
      const external = /^https?:/i.test(m[6]);
      out.push(
        <a
          key={key}
          href={safeHref(m[6])}
          {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
          className="font-medium text-sky-700 underline decoration-sky-300 underline-offset-2 hover:text-sky-900 dark:text-sky-400"
        >
          {m[5]}
        </a>,
      );
    } else if (m[7]) {
      out.push(<strong key={key}>{m[8]}</strong>);
    } else if (m[9]) {
      out.push(<em key={key}>{m[10]}</em>);
    } else if (m[11]) {
      out.push(
        <code
          key={key}
          className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[0.9em] text-slate-800 dark:bg-slate-800 dark:text-slate-200"
        >
          {m[12]}
        </code>,
      );
    }
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function BlogMarkdown({ content, className }: { content: string; className?: string }) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;
  let k = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }

    const h = /^(#{1,3})\s+(.+?)\s*$/.exec(line);
    if (h) {
      const level = h[1].length;
      const id = slug(h[2]);
      const text = inline(h[2]);
      if (level === 3)
        blocks.push(
          <h3 key={k++} id={id} className="mt-8 scroll-mt-24 font-serif text-xl font-bold">
            {text}
          </h3>,
        );
      else
        blocks.push(
          <h2 key={k++} id={id} className="mt-10 scroll-mt-24 font-serif text-2xl font-bold">
            {text}
          </h2>,
        );
      i++;
      continue;
    }

    if (/^---+$/.test(line.trim())) {
      blocks.push(<hr key={k++} className="my-8 border-slate-200 dark:border-slate-800" />);
      i++;
      continue;
    }

    if (line.startsWith(">")) {
      const q: string[] = [];
      while (i < lines.length && lines[i].startsWith(">")) q.push(lines[i++].replace(/^>\s?/, ""));
      blocks.push(
        <blockquote
          key={k++}
          className="my-6 border-l-4 border-sky-500 bg-sky-50 px-5 py-3 font-serif text-lg italic text-slate-700 dark:bg-sky-500/10 dark:text-slate-200"
        >
          {inline(q.join(" "))}
        </blockquote>,
      );
      continue;
    }

    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i]))
        items.push(lines[i++].replace(/^\s*[-*]\s+/, ""));
      blocks.push(
        <ul key={k++} className="my-4 list-disc space-y-1.5 pl-6 marker:text-sky-500">
          {items.map((t, n) => (
            <li key={n}>{inline(t)}</li>
          ))}
        </ul>,
      );
      continue;
    }

    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i]))
        items.push(lines[i++].replace(/^\s*\d+[.)]\s+/, ""));
      blocks.push(
        <ol
          key={k++}
          className="my-4 list-decimal space-y-1.5 pl-6 marker:font-semibold marker:text-sky-600"
        >
          {items.map((t, n) => (
            <li key={n}>{inline(t)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    // Paragraph: consume until blank line or another block starts.
    const para: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,3}\s|>|\s*[-*]\s+|\s*\d+[.)]\s+|---+$)/.test(lines[i])
    )
      para.push(lines[i++]);
    blocks.push(
      <p key={k++} className="my-4">
        {para.map((l, n) => (
          <Fragment key={n}>
            {n > 0 && " "}
            {inline(l)}
          </Fragment>
        ))}
      </p>,
    );
  }

  return (
    <div
      className={cn(
        "text-[17px] leading-8 text-slate-700 dark:text-slate-300 [&_h2]:text-slate-900 [&_h3]:text-slate-900 dark:[&_h2]:text-white dark:[&_h3]:text-white",
        className,
      )}
    >
      {blocks}
    </div>
  );
}
