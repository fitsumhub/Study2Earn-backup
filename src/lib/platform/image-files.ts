/** Shared checks for pictures picked, dropped or pasted into articles. */
import { LIMITS } from "./constants";

/** Why this file can't be used as an article picture, or null when it can. */
export function imageProblem(file: File): string | null {
  if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type))
    return "Choose a JPG, PNG, WebP or GIF image.";
  if (file.size > LIMITS.imageMaxBytes)
    return `That image is too large (max ${Math.round(LIMITS.imageMaxBytes / 1024 / 1024)} MB).`;
  return null;
}

export const altFromName = (name: string) =>
  name
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);

/** True while something that carries files is being dragged. */
export const dragsFiles = (e: { dataTransfer: DataTransfer | null }) =>
  !!e.dataTransfer?.types.includes("Files");
