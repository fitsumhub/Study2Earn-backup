/**
 * The studio's rich-text editor (Tiptap v3). It produces the HTML subset the server sanitiser keeps
 * (h2–h4, lists, quotes, code, links, images, alignment); the server sanitises again on every save,
 * so nothing here is a security boundary.
 *
 * Content the visual editor can't represent (tables, figures) would be dropped by its schema, so an
 * article containing them opens in the HTML view instead and switching to visual asks first.
 */
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import { Image } from "@tiptap/extension-image";
import { Placeholder } from "@tiptap/extension-placeholder";
import { TextAlign } from "@tiptap/extension-text-align";
import { StarterKit } from "@tiptap/starter-kit";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Code,
  CodeXml,
  Heading2,
  Heading3,
  Heading4,
  ImagePlus,
  Italic,
  ListTree,
  Link2,
  Link2Off,
  List,
  ListOrdered,
  Loader2,
  Minus,
  Pilcrow,
  Quote,
  Redo2,
  RemoveFormatting,
  SquareCode,
  Strikethrough,
  TextQuote,
  Underline,
  Undo2,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { ArrangeDialog } from "@/components/cms/arrange-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { errorMessage } from "@/lib/api/client";
import { uploadFile } from "@/lib/api/upload-client";
import { altFromName, dragsFiles, imageProblem } from "@/lib/platform/image-files";
import { cn } from "@/lib/utils";

const UNSUPPORTED = /<(table|figure|iframe|video|audio)\b/i;

/** What the sanitiser accepts in links; anything else is refused before it reaches the server. */
function normalizeHref(raw: string): string | null {
  const v = raw.trim();
  if (!v) return null;
  if (v.startsWith("/") && !v.startsWith("//")) return v;
  if (/^(mailto|tel):/i.test(v)) return v;
  if (/^https?:\/\//i.test(v)) {
    try {
      return new URL(v).toString();
    } catch {
      return null;
    }
  }
  if (/^[\w.-]+\.[a-z]{2,}(\/|$)/i.test(v)) return `https://${v}`;
  return null;
}

export function countWordsInHtml(html: string): number {
  const text = html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&[a-z]+;/g, " ");
  return text.split(/\s+/).filter(Boolean).length;
}

type Props = {
  value: string;
  onChange: (html: string) => void;
  /** Accessible name of the writing area. */
  label: string;
  placeholder?: string;
  lang?: "en" | "am";
  readOnly?: boolean;
  className?: string;
};

export function RichTextEditor({
  value,
  onChange,
  label,
  placeholder,
  lang = "en",
  readOnly = false,
  className,
}: Props) {
  const [mode, setMode] = useState<"visual" | "html">(() =>
    UNSUPPORTED.test(value) ? "html" : "visual",
  );
  const [confirmVisual, setConfirmVisual] = useState(false);
  const lastEmitted = useRef(value);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const editorRef = useRef<Editor | null>(null);
  const [dragging, setDragging] = useState(false);
  const [dropped, setDropped] = useState<string | null>(null);

  /** Pictures dropped or pasted into the text are uploaded and placed where they landed. */
  const addPictures = async (files: File[], at: number) => {
    let pos = at;
    for (const [i, file] of files.entries()) {
      const problem = imageProblem(file);
      if (problem) {
        toast.error(problem);
        continue;
      }
      setDropped(`Uploading picture ${i + 1} of ${files.length}…`);
      try {
        const alt = altFromName(file.name) || "Article picture";
        const up = await uploadFile(file, "article-image", { alt });
        const e = editorRef.current;
        if (!e || e.isDestroyed) return;
        const end = e.state.doc.content.size;
        pos = Math.min(pos, end);
        e.chain()
          .insertContentAt(pos, { type: "image", attrs: { src: up.url, alt: up.alt ?? alt } })
          .run();
        pos += e.state.doc.content.size - end;
      } catch (err) {
        toast.error(errorMessage(err));
      }
    }
    setDropped(null);
  };

  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: false,
    editable: !readOnly,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3, 4] },
        link: {
          openOnClick: false,
          autolink: true,
          linkOnPaste: true,
          defaultProtocol: "https",
          protocols: ["http", "https", "mailto", "tel"],
          HTMLAttributes: { rel: null, target: null },
        },
      }),
      Image.configure({ inline: false, allowBase64: false }),
      Placeholder.configure({ placeholder: placeholder ?? "Start writing…" }),
      TextAlign.configure({
        types: ["heading", "paragraph"],
        alignments: ["left", "center", "right"],
      }),
    ],
    content: mode === "visual" ? value || "" : "",
    editorProps: {
      attributes: {
        class: "article-body s2e-editor min-h-[22rem] px-4 py-4 outline-none sm:px-6",
        "aria-label": label,
        "aria-multiline": "true",
        role: "textbox",
        lang,
        spellcheck: "true",
      },
      handleDrop: (view, event, _slice, moved) => {
        const files = Array.from(event.dataTransfer?.files ?? []);
        setDragging(false);
        if (moved || !files.length || !view.editable) return false;
        event.preventDefault();
        const at = view.posAtCoords({ left: event.clientX, top: event.clientY });
        void addPictures(files, at?.pos ?? view.state.doc.content.size);
        return true;
      },
      handlePaste: (view, event) => {
        const files = Array.from(event.clipboardData?.files ?? []);
        // Text copied from a document also carries a picture of itself: keep the text.
        if (!files.length || event.clipboardData?.getData("text/plain") || !view.editable)
          return false;
        void addPictures(files, view.state.selection.from);
        return true;
      },
    },
    onUpdate: ({ editor: e }) => {
      // The trailing empty paragraph only exists so the cursor can get past a final list/image.
      const html = e.isEmpty ? "" : e.getHTML().replace(/(?:<p><\/p>)+$/, "");
      lastEmitted.current = html;
      onChangeRef.current(html);
    },
  });

  editorRef.current = editor;

  useEffect(() => {
    if (editor && editor.isEditable === readOnly) editor.setEditable(!readOnly, false);
  }, [editor, readOnly]);

  // Outside changes (loading an article, restoring a revision) replace the document.
  useEffect(() => {
    if (!editor || mode !== "visual") return;
    if (value === lastEmitted.current) return;
    lastEmitted.current = value;
    editor.commands.setContent(value || "", { emitUpdate: false });
  }, [editor, value, mode]);

  const switchTo = (next: "visual" | "html", force = false) => {
    if (next === mode) return;
    if (next === "visual") {
      if (!force && UNSUPPORTED.test(value)) {
        setConfirmVisual(true);
        return;
      }
      lastEmitted.current = value;
      editor?.commands.setContent(value || "", { emitUpdate: false });
      // Normalise to what the editor keeps so "dirty" reflects reality.
      const html = editor && !editor.isEmpty ? editor.getHTML() : "";
      if (html !== value) {
        lastEmitted.current = html;
        onChangeRef.current(html);
      }
    }
    setMode(next);
  };

  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl border border-slate-200 bg-white focus-within:border-sky-400 focus-within:ring-2 focus-within:ring-sky-100 dark:border-slate-700 dark:bg-slate-950 dark:focus-within:ring-sky-900/40",
        className,
      )}
    >
      {readOnly ? null : mode === "visual" ? (
        editor ? (
          <Toolbar editor={editor} onHtml={() => switchTo("html")} />
        ) : (
          <div className="h-11 border-b border-slate-100 dark:border-slate-800" />
        )
      ) : (
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900">
          <span className="font-semibold text-slate-600 dark:text-slate-300">HTML view</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 text-xs"
            onClick={() => switchTo("visual")}
          >
            Back to visual editor
          </Button>
        </div>
      )}

      {mode === "visual" ? (
        editor ? (
          <div
            className="relative"
            onDragOver={(e) => !readOnly && dragsFiles(e) && setDragging(true)}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
            }}
            onDrop={() => setDragging(false)}
          >
            <EditorContent editor={editor} />
            {(dragging || dropped) && (
              <div
                role="status"
                className="pointer-events-none absolute inset-2 grid place-items-center rounded-xl border-2 border-dashed border-sky-500 bg-sky-50/70 text-sm font-semibold text-sky-800 dark:bg-sky-950/70 dark:text-sky-100"
              >
                {dropped ?? "Drop pictures where you want them"}
              </div>
            )}
          </div>
        ) : (
          <div className="min-h-[22rem] px-6 py-4 text-sm text-slate-400">Loading editor…</div>
        )
      ) : (
        <>
          {UNSUPPORTED.test(value) && (
            <p className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-100">
              This text contains a table or figure. The visual editor can't keep those, so edit it
              here. Allowed tags: headings (h2–h4), paragraphs, lists, links, images, quotes, code,
              tables.
            </p>
          )}
          <textarea
            aria-label={`${label} (HTML)`}
            lang={lang}
            spellCheck={false}
            readOnly={readOnly}
            value={value}
            onChange={(e) => {
              lastEmitted.current = e.target.value;
              onChange(e.target.value);
            }}
            className="block min-h-[22rem] w-full resize-y bg-white px-4 py-3 font-mono text-[13px] leading-relaxed text-slate-800 outline-none dark:bg-slate-950 dark:text-slate-200"
          />
        </>
      )}

      <Dialog open={confirmVisual} onOpenChange={setConfirmVisual}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Switch to the visual editor?</DialogTitle>
            <DialogDescription>
              The visual editor can't show tables or figures. Switching will remove them from this
              text (you can still undo by restoring an earlier revision).
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmVisual(false)}>
              Stay in HTML
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                setConfirmVisual(false);
                switchTo("visual", true);
              }}
            >
              Switch and remove them
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ── Toolbar ─────────────────────────────────────────────────────────────────

function ToolButton({
  label,
  active,
  disabled,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active ?? undefined}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()} // keep the selection in the editor
      onClick={onClick}
      className={cn(
        "grid size-8 shrink-0 place-items-center rounded-md text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 disabled:pointer-events-none disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white",
        active && "bg-sky-100 text-sky-800 hover:bg-sky-100 dark:bg-sky-900/60 dark:text-sky-100",
      )}
    >
      {children}
    </button>
  );
}

const Sep = () => (
  <span aria-hidden="true" className="mx-0.5 h-5 w-px shrink-0 bg-slate-200 dark:bg-slate-700" />
);

function Toolbar({ editor, onHtml }: { editor: Editor; onHtml: () => void }) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      p: e.isActive("paragraph"),
      h2: e.isActive("heading", { level: 2 }),
      h3: e.isActive("heading", { level: 3 }),
      h4: e.isActive("heading", { level: 4 }),
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      underline: e.isActive("underline"),
      strike: e.isActive("strike"),
      code: e.isActive("code"),
      bullet: e.isActive("bulletList"),
      ordered: e.isActive("orderedList"),
      quote: e.isActive("blockquote"),
      codeBlock: e.isActive("codeBlock"),
      link: e.isActive("link"),
      image: e.isActive("image"),
      left: e.isActive({ textAlign: "left" }),
      center: e.isActive({ textAlign: "center" }),
      right: e.isActive({ textAlign: "right" }),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
      words: e.state.doc.textContent.split(/\s+/).filter(Boolean).length,
    }),
  });

  const fileRef = useRef<HTMLInputElement>(null);
  const [arranging, setArranging] = useState(false);
  const [uploading, setUploading] = useState<number | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkValue, setLinkValue] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);
  /** insert: a freshly uploaded image waiting for its description; edit: the selected image. */
  const [alt, setAlt] = useState<
    { mode: "insert"; src: string; fallback: string } | { mode: "edit" } | null
  >(null);
  const [altValue, setAltValue] = useState("");

  const c = () => editor.chain().focus();

  const finishAlt = (save: boolean) => {
    if (!alt) return;
    const text = altValue.trim().slice(0, 200);
    if (alt.mode === "insert")
      c()
        .setImage({ src: alt.src, alt: (save && text) || alt.fallback })
        .run();
    else if (save) c().updateAttributes("image", { alt: text }).run();
    setAlt(null);
  };

  const openLink = () => {
    setLinkValue((editor.getAttributes("link").href as string | undefined) ?? "");
    setLinkError(null);
    setLinkOpen(true);
  };

  const applyLink = () => {
    if (!linkValue.trim()) {
      c().extendMarkRange("link").unsetLink().run();
      setLinkOpen(false);
      return;
    }
    const href = normalizeHref(linkValue);
    if (!href) {
      setLinkError("Use a full address (https://…), a site path (/blog/…), mailto: or tel:.");
      return;
    }
    if (editor.state.selection.empty && !editor.isActive("link")) {
      c()
        .insertContent({
          type: "text",
          text: linkValue.trim(),
          marks: [{ type: "link", attrs: { href } }],
        })
        .run();
    } else {
      c().extendMarkRange("link").setLink({ href }).run();
    }
    setLinkOpen(false);
  };

  const openAlt = () => {
    setAltValue((editor.getAttributes("image").alt as string | undefined) ?? "");
    setAlt({ mode: "edit" });
  };

  const onPickImage = async (file: File | undefined) => {
    if (fileRef.current) fileRef.current.value = "";
    if (!file) return;
    const problem = imageProblem(file);
    if (problem) {
      toast.error(problem);
      return;
    }
    const defaultAlt = altFromName(file.name);
    setUploading(0);
    try {
      const up = await uploadFile(file, "article-image", {
        alt: defaultAlt,
        onProgress: setUploading,
      });
      // Ask for a real description before it goes in (screen readers and search use it).
      setAltValue(up.alt ?? defaultAlt);
      setAlt({ mode: "insert", src: up.url, fallback: up.alt ?? defaultAlt });
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setUploading(null);
    }
  };

  return (
    <div className="sticky top-0 z-10 border-b border-slate-100 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95">
      <div
        role="toolbar"
        aria-label="Formatting"
        className="flex flex-wrap items-center gap-0.5 px-2 py-1.5"
      >
        <ToolButton label="Undo" disabled={!s.canUndo} onClick={() => c().undo().run()}>
          <Undo2 className="size-4" />
        </ToolButton>
        <ToolButton label="Redo" disabled={!s.canRedo} onClick={() => c().redo().run()}>
          <Redo2 className="size-4" />
        </ToolButton>
        <Sep />
        <ToolButton
          label="Paragraph"
          active={s.p && !s.image}
          onClick={() => c().setParagraph().run()}
        >
          <Pilcrow className="size-4" />
        </ToolButton>
        <ToolButton
          label="Heading"
          active={s.h2}
          onClick={() => c().toggleHeading({ level: 2 }).run()}
        >
          <Heading2 className="size-4" />
        </ToolButton>
        <ToolButton
          label="Subheading"
          active={s.h3}
          onClick={() => c().toggleHeading({ level: 3 }).run()}
        >
          <Heading3 className="size-4" />
        </ToolButton>
        <ToolButton
          label="Small heading"
          active={s.h4}
          onClick={() => c().toggleHeading({ level: 4 }).run()}
        >
          <Heading4 className="size-4" />
        </ToolButton>
        <Sep />
        <ToolButton label="Bold (Ctrl+B)" active={s.bold} onClick={() => c().toggleBold().run()}>
          <Bold className="size-4" />
        </ToolButton>
        <ToolButton
          label="Italic (Ctrl+I)"
          active={s.italic}
          onClick={() => c().toggleItalic().run()}
        >
          <Italic className="size-4" />
        </ToolButton>
        <ToolButton
          label="Underline (Ctrl+U)"
          active={s.underline}
          onClick={() => c().toggleUnderline().run()}
        >
          <Underline className="size-4" />
        </ToolButton>
        <ToolButton
          label="Strikethrough"
          active={s.strike}
          onClick={() => c().toggleStrike().run()}
        >
          <Strikethrough className="size-4" />
        </ToolButton>
        <ToolButton label="Inline code" active={s.code} onClick={() => c().toggleCode().run()}>
          <Code className="size-4" />
        </ToolButton>
        <Sep />
        <ToolButton
          label="Bulleted list"
          active={s.bullet}
          onClick={() => c().toggleBulletList().run()}
        >
          <List className="size-4" />
        </ToolButton>
        <ToolButton
          label="Numbered list"
          active={s.ordered}
          onClick={() => c().toggleOrderedList().run()}
        >
          <ListOrdered className="size-4" />
        </ToolButton>
        <ToolButton label="Quote" active={s.quote} onClick={() => c().toggleBlockquote().run()}>
          <Quote className="size-4" />
        </ToolButton>
        <ToolButton
          label="Code block"
          active={s.codeBlock}
          onClick={() => c().toggleCodeBlock().run()}
        >
          <SquareCode className="size-4" />
        </ToolButton>
        <ToolButton label="Divider" onClick={() => c().setHorizontalRule().run()}>
          <Minus className="size-4" />
        </ToolButton>
        <Sep />
        <ToolButton label={s.link ? "Edit link" : "Add link"} active={s.link} onClick={openLink}>
          <Link2 className="size-4" />
        </ToolButton>
        {s.link && (
          <ToolButton
            label="Remove link"
            onClick={() => c().extendMarkRange("link").unsetLink().run()}
          >
            <Link2Off className="size-4" />
          </ToolButton>
        )}
        <ToolButton
          label="Insert image"
          disabled={uploading !== null}
          onClick={() => fileRef.current?.click()}
        >
          {uploading !== null ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <ImagePlus className="size-4" />
          )}
        </ToolButton>
        {s.image && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={openAlt}
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md bg-sky-50 px-2 text-xs font-semibold text-sky-800 hover:bg-sky-100 dark:bg-sky-950 dark:text-sky-200"
          >
            <TextQuote className="size-3.5" /> Alt text
          </button>
        )}
        <Sep />
        <ToolButton
          label="Align left"
          active={s.left}
          onClick={() => c().setTextAlign("left").run()}
        >
          <AlignLeft className="size-4" />
        </ToolButton>
        <ToolButton
          label="Align centre"
          active={s.center}
          onClick={() => c().setTextAlign("center").run()}
        >
          <AlignCenter className="size-4" />
        </ToolButton>
        <ToolButton
          label="Align right"
          active={s.right}
          onClick={() => c().setTextAlign("right").run()}
        >
          <AlignRight className="size-4" />
        </ToolButton>
        <ToolButton label="Clear formatting" onClick={() => c().unsetAllMarks().clearNodes().run()}>
          <RemoveFormatting className="size-4" />
        </ToolButton>
        <Sep />
        <ToolButton label="Arrange (drag to reorder)" onClick={() => setArranging(true)}>
          <ListTree className="size-4" />
        </ToolButton>
        <ToolButton label="Edit as HTML" onClick={onHtml}>
          <CodeXml className="size-4" />
        </ToolButton>
        <span
          className="ml-auto shrink-0 pl-2 text-xs tabular-nums text-slate-500"
          aria-live="polite"
        >
          {uploading !== null
            ? `Uploading image… ${uploading}%`
            : `${s.words.toLocaleString()} words`}
        </span>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => void onPickImage(e.target.files?.[0])}
      />

      {arranging && <ArrangeDialog editor={editor} onClose={() => setArranging(false)} />}

      <Dialog open={linkOpen} onOpenChange={setLinkOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{s.link ? "Edit link" : "Add a link"}</DialogTitle>
            <DialogDescription>
              Links to other sites open in a new tab. Leave empty to remove the link.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              applyLink();
            }}
            className="space-y-2"
          >
            <label htmlFor="rte-link" className="text-sm font-semibold">
              Address
            </label>
            <Input
              id="rte-link"
              autoFocus
              value={linkValue}
              onChange={(e) => setLinkValue(e.target.value)}
              placeholder="https://… or /past-exams/…"
            />
            {linkError && <p className="text-xs font-medium text-rose-600">{linkError}</p>}
            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setLinkOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Apply</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={alt !== null} onOpenChange={(open) => !open && finishAlt(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Describe this image</DialogTitle>
            <DialogDescription>
              Alt text is read aloud to blind readers and helps search engines. Say what the image
              shows, e.g. “Hand-drawn diagram of the Krebs cycle”.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              finishAlt(true);
            }}
            className="space-y-2"
          >
            <label htmlFor="rte-alt" className="text-sm font-semibold">
              Alt text
            </label>
            <Input
              id="rte-alt"
              autoFocus
              value={altValue}
              maxLength={200}
              onChange={(e) => setAltValue(e.target.value)}
            />
            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => finishAlt(false)}>
                {alt?.mode === "insert" ? "Use file name" : "Cancel"}
              </Button>
              <Button type="submit">{alt?.mode === "insert" ? "Insert image" : "Save"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
