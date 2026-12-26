/** Reorder an article's headings, paragraphs and pictures by dragging them (or with the arrows). */
import { useEditorState, type Editor } from "@tiptap/react";
import { Fragment, type Node } from "@tiptap/pm/model";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const KIND: Record<string, string> = {
  heading: "Heading",
  paragraph: "Text",
  image: "Picture",
  bulletList: "List",
  orderedList: "Numbered list",
  blockquote: "Quote",
  codeBlock: "Code",
  horizontalRule: "Divider",
};

const blocksOf = (editor: Editor) => {
  const list: Node[] = [];
  editor.state.doc.forEach((n) => list.push(n));
  return list;
};

/** One transaction, so Ctrl+Z puts the block back. */
function move(editor: Editor, from: number, to: number) {
  const blocks = blocksOf(editor);
  if (from === to || to < 0 || to >= blocks.length) return;
  const [picked] = blocks.splice(from, 1);
  blocks.splice(to, 0, picked);
  const { state, view } = editor;
  view.dispatch(state.tr.replaceWith(0, state.doc.content.size, Fragment.from(blocks)));
}

export function ArrangeDialog({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const blocks = useEditorState({ editor, selector: ({ editor: e }) => blocksOf(e) });
  const [dragged, setDragged] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby={undefined} className="flex max-h-[85vh] max-w-lg flex-col">
        <DialogHeader>
          <DialogTitle>Arrange the article</DialogTitle>
        </DialogHeader>
        <p className="text-xs text-slate-500">Drag a row to move it, or use the arrows.</p>
        <ol className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1">
          {blocks.map((n, i) => {
            // The editor keeps an empty last line for the cursor; nobody needs to move it.
            if (n.type.name === "paragraph" && !n.textContent) return null;
            return (
              <li
                key={i}
                draggable
                onDragStart={(e) => {
                  setDragged(i);
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", String(i));
                }}
                onDragOver={(e) => {
                  if (dragged === null) return;
                  e.preventDefault();
                  setOver(i);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragged !== null) move(editor, dragged, i);
                  setDragged(null);
                  setOver(null);
                }}
                onDragEnd={() => {
                  setDragged(null);
                  setOver(null);
                }}
                className={cn(
                  "flex cursor-grab items-center gap-2 rounded-lg border border-slate-200 bg-white px-2 py-1.5 active:cursor-grabbing dark:border-slate-700 dark:bg-slate-900",
                  dragged === i && "opacity-40",
                  over === i && dragged !== i && "border-sky-500 bg-sky-50 dark:bg-sky-950/40",
                )}
              >
                <GripVertical className="size-4 shrink-0 text-slate-400" aria-hidden="true" />
                <span className="w-16 shrink-0 text-[11px] font-semibold uppercase text-slate-500">
                  {KIND[n.type.name] ?? "Block"}
                </span>
                {n.type.name === "image" ? (
                  <img
                    src={n.attrs.src as string}
                    alt={(n.attrs.alt as string) ?? ""}
                    draggable={false}
                    className="h-10 w-16 rounded object-cover"
                  />
                ) : null}
                <span className="min-w-0 flex-1 truncate text-sm">
                  {n.type.name === "image" ? (n.attrs.alt as string) : n.textContent}
                </span>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-7"
                  aria-label={`Move block ${i + 1} up`}
                  disabled={i === 0}
                  onClick={() => move(editor, i, i - 1)}
                >
                  <ArrowUp className="size-3.5" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-7"
                  aria-label={`Move block ${i + 1} down`}
                  disabled={i === blocks.length - 1}
                  onClick={() => move(editor, i, i + 1)}
                >
                  <ArrowDown className="size-3.5" />
                </Button>
              </li>
            );
          })}
        </ol>
        <Button type="button" onClick={onClose}>
          Done
        </Button>
      </DialogContent>
    </Dialog>
  );
}
