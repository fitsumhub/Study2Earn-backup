/** A target that accepts an image file dragged from the computer. */
import { useState, type ReactNode } from "react";

import { dragsFiles } from "@/lib/platform/image-files";
import { cn } from "@/lib/utils";

export function DropZone({
  onFile,
  disabled,
  className,
  children,
}: {
  onFile: (file: File) => void;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const [over, setOver] = useState(false);
  return (
    <div
      onDragOver={(e) => {
        if (disabled || !dragsFiles(e)) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={(e) => {
        setOver(false);
        if (disabled || !dragsFiles(e)) return;
        e.preventDefault();
        const file = e.dataTransfer.files[0];
        if (file) onFile(file);
      }}
      className={cn(
        "rounded-xl transition",
        over && "bg-sky-50 ring-2 ring-sky-500 ring-offset-2 dark:bg-sky-950/40",
        className,
      )}
    >
      {children}
    </div>
  );
}
