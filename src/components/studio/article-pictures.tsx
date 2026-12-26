/**
 * Optional pictures for an article: a top picture (also the thumbnail on blog cards),
 * plus pictures placed in the middle or at the bottom of the text. Middle and bottom
 * pictures are ordinary images in the article body, so they can also be moved there.
 */
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { DropZone } from "@/components/studio/drop-zone";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/api/client";
import { uploadFile } from "@/lib/api/upload-client";
import { imageProblem } from "@/lib/platform/image-files";

type Spot = "middle" | "bottom";

const parse = (html: string) => new DOMParser().parseFromString(html, "text/html").body;

/** Middle means before the first block that starts past the halfway point of the text. */
export function insertPicture(html: string, spot: Spot, src: string, alt: string): string {
  const body = parse(html);
  const img = body.ownerDocument.createElement("img");
  img.setAttribute("src", src);
  img.setAttribute("alt", alt);
  const blocks = Array.from(body.children);
  let before: Element | null = null;
  if (spot === "middle" && blocks.length > 1) {
    const half = (body.textContent?.length ?? 0) / 2;
    let seen = 0;
    before =
      blocks.find((block, i) => {
        const found = i > 0 && seen >= half;
        seen += block.textContent?.length ?? 0;
        return found;
      }) ?? blocks[blocks.length - 1];
  }
  body.insertBefore(img, before);
  return body.innerHTML;
}

export function removePicture(html: string, src: string): string {
  const body = parse(html);
  body.querySelectorAll("img").forEach((img) => {
    if (img.getAttribute("src") === src) img.remove();
  });
  return body.innerHTML;
}

export function picturesIn(html: string): { src: string; alt: string; where: string }[] {
  if (typeof DOMParser === "undefined" || !html.includes("<img")) return [];
  const body = parse(html);
  const total = body.textContent?.length || 1;
  return Array.from(body.querySelectorAll("img")).map((img) => {
    const range = body.ownerDocument.createRange();
    range.setStart(body, 0);
    range.setEndBefore(img);
    const at = range.toString().length / total;
    return {
      src: img.getAttribute("src") ?? "",
      alt: img.getAttribute("alt") ?? "",
      where: at < 0.2 ? "Near the top" : at > 0.85 ? "At the bottom" : "In the middle",
    };
  });
}

export function ArticlePictures({
  top,
  html,
  htmlAm,
  title,
  disabled,
  onChange,
}: {
  top: ReactNode;
  html: string;
  htmlAm: string;
  title: string;
  disabled?: boolean;
  onChange: (patch: { contentHtml: string; contentHtmlAm: string }) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const spot = useRef<Spot>("middle");
  const [busy, setBusy] = useState<Spot | null>(null);
  const pictures = picturesIn(html);

  const pick = async (file: File | undefined, where: Spot = spot.current) => {
    if (inputRef.current) inputRef.current.value = "";
    if (!file) return;
    const problem = imageProblem(file);
    if (problem) return void toast.error(problem);
    setBusy(where);
    try {
      const alt = title.trim() || "Article picture";
      const up = await uploadFile(file, "article-image", { alt });
      onChange({
        contentHtml: insertPicture(html, where, up.url, alt),
        // The Amharic version gets it too, when there is one.
        contentHtmlAm: htmlAm ? insertPicture(htmlAm, where, up.url, alt) : htmlAm,
      });
      toast.success(where === "middle" ? "Added in the middle." : "Added at the bottom.");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const add = (where: Spot, label: string) => (
    <DropZone onFile={(f) => void pick(f, where)} disabled={disabled || busy !== null}>
      <button
        type="button"
        disabled={disabled || busy !== null}
        onClick={() => {
          spot.current = where;
          inputRef.current?.click();
        }}
        className="flex w-full flex-col items-center gap-1 rounded-xl border-2 border-dashed border-slate-300 px-3 py-4 text-sm font-semibold hover:border-sky-400 hover:bg-sky-50/50 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-sky-950/30"
      >
        {busy === where ? (
          <Loader2 className="size-5 animate-spin text-sky-600" />
        ) : (
          <ImagePlus className="size-5 text-slate-400" />
        )}
        {label}
        <span className="text-xs font-normal text-slate-500">Drop here or click</span>
      </button>
    </DropZone>
  );

  return (
    <section className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
      <h3 className="text-sm font-semibold">Pictures (optional)</h3>
      <p className="text-xs text-slate-500">
        The top picture is also the thumbnail students see on the blog.
      </p>
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        <div>
          <p className="mb-1.5 text-xs font-semibold text-slate-500">Top and thumbnail</p>
          {top}
        </div>
        <div>
          <p className="mb-1.5 text-xs font-semibold text-slate-500">Inside the article</p>
          <div className="grid grid-cols-2 gap-2">
            {add("middle", "Add in the middle")}
            {add("bottom", "Add at the bottom")}
          </div>
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => void pick(e.target.files?.[0])}
          />
          {pictures.length > 0 && (
            <ul className="mt-3 space-y-2">
              {pictures.map((p, i) => (
                <li key={`${p.src}-${i}`} className="flex items-center gap-3">
                  <img src={p.src} alt={p.alt} className="h-14 w-20 rounded-lg object-cover" />
                  <span className="flex-1 text-xs font-medium">{p.where}</span>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    disabled={disabled}
                    aria-label={`Remove picture ${i + 1}`}
                    className="text-rose-600"
                    onClick={() =>
                      onChange({
                        contentHtml: removePicture(html, p.src),
                        contentHtmlAm: htmlAm ? removePicture(htmlAm, p.src) : htmlAm,
                      })
                    }
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
