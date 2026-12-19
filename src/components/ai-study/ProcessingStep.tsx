import { StudySetGenerationCard } from "./StudySetGenerationCard";

export function ProcessingStep({
  step,
  pct,
  filename,
}: {
  step: number;
  pct: number;
  filename: string;
}) {
  return (
    <div className="flex min-h-[calc(100vh-4rem)] flex-col items-center justify-center px-4 py-8 animate-in fade-in-0 duration-500">
      <StudySetGenerationCard
        step={step}
        pct={pct}
        filename={filename}
        sourceType="DOCUMENT"
      />
    </div>
  );
}
