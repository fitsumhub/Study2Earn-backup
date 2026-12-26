import {
  BookOpen,
  Brain,
  CheckCircle2,
  ExternalLink,
  FileQuestion,
  FileText,
  GraduationCap,
  Layers,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  SpellCheck,
  Upload,
  Zap,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { extractFileText } from "@/components/ai-study/text-extraction";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useAdminAiStudy } from "@/lib/admin-ai-study-store";
import { extractForAplus } from "@/lib/aplus/extract";
import { hashText } from "@/lib/aplus/analyze";
import { saveAiStudyDocumentFn } from "@/lib/api/ai-study-db.functions";
import { generateCompleteStudySetFn } from "@/lib/api/ai-study.functions";
import {
  synthesizeDefaultCheatSheet,
  synthesizeDefaultOverview,
  type StudySet,
} from "@/lib/study-set-store";
import { cn } from "@/lib/utils";

const SUBJECT_OPTIONS = [
  "Computer Science",
  "Physics",
  "Mathematics",
  "Biology",
  "Chemistry",
  "Economics",
  "Engineering",
  "General",
];

const SAMPLE_LECTURES: Record<
  string,
  { title: string; courseCode: string; subject: string; text: string }
> = {
  os: {
    title: "Operating Systems: Virtual Memory & Page Replacement",
    courseCode: "COSC 3012",
    subject: "Computer Science",
    text: `Virtual memory separates user logical memory from physical memory, allowing execution of processes not completely in memory. It provides large address spaces and shared memory between processes.
Paging divides logical memory into fixed-size pages and physical memory into frames. The Memory Management Unit (MMU) uses the page table to translate logical addresses to physical addresses.
When a process accesses a page not resident in RAM, the hardware raises a page fault trap. The operating system handles the trap by:
1. Checking if the memory address is valid.
2. Finding a free frame in physical RAM.
3. Reading the page from disk into the frame via I/O.
4. Updating the page table valid bit.
5. Restarting the instruction that caused the trap.
Page replacement algorithms determine which page to evict when RAM is full:
- FIFO (First-In, First-Out): Suffers from Belady's Anomaly where allocating more frames increases page faults.
- Optimal Algorithm (OPT): Evicts the page that will not be used for the longest period; impossible to implement in practice but serves as a theoretical benchmark.
- LRU (Least Recently Used): Approximates OPT by replacing the page that has not been referenced for the longest period. Implemented using counters or stack.
- Clock / Second-Chance Algorithm: Uses a reference bit to approximate LRU efficiently.
Thrashing occurs when a computer's virtual memory subsystem is in constant state of paging, spending more time swapping pages than executing instructions. Caused by insufficient physical memory for process working sets.`,
  },
  circuits: {
    title: "Electric Circuits: Kirchhoff's Laws & AC Impedance",
    courseCode: "PHYS 1022",
    subject: "Physics",
    text: `Kirchhoff's Current Law (KCL) states that the algebraic sum of currents entering any electrical node is zero, grounded on the Conservation of Electric Charge: Sigma(I_in) = Sigma(I_out).
Kirchhoff's Voltage Law (KVL) states that the directed sum of electrical potential differences around any closed loop is zero, based on the Conservation of Energy: Sigma(V) = 0.
In AC circuits with sinusoidal excitation v(t) = V_m * cos(omega * t + phi), capacitors and inductors oppose current through reactances:
- Inductive Reactance: X_L = omega * L. Current lags voltage by 90 degrees.
- Capacitive Reactance: X_C = 1 / (omega * C). Current leads voltage by 90 degrees.
Complex Impedance Z = R + j * (X_L - X_C). Magnitude |Z| = sqrt(R^2 + (X_L - X_C)^2).
At electrical resonance, X_L = X_C, omega_0 = 1 / sqrt(L * C). Impedance is purely resistive and minimum, maximizing current throughput. Common examination distractor: confusing RMS voltage V_rms = V_m / sqrt(2) with peak-to-peak voltage.`,
  },
};

export function LectureIngestionAdmin() {
  const { saveSet } = useAdminAiStudy();
  const [courseCode, setCourseCode] = useState("COSC 3012");
  const [title, setTitle] = useState("Operating Systems: Virtual Memory & Page Replacement");
  const [subject, setSubject] = useState("Computer Science");
  const [lectureText, setLectureText] = useState(SAMPLE_LECTURES.os.text);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [uploadedDocMeta, setUploadedDocMeta] = useState<{
    fileName: string;
    sizeBytes: number;
    mimeType?: string;
    unitCount: number;
    unitKind: "page" | "slide" | "section";
    language: "en" | "am";
    ocrPages: number;
  } | null>(null);
  const [createdSet, setCreatedSet] = useState<StudySet | null>(null);

  const wordCount = lectureText.trim() ? lectureText.trim().split(/\s+/).length : 0;
  const charCount = lectureText.length;

  const handleLoadSample = (key: "os" | "circuits") => {
    const s = SAMPLE_LECTURES[key];
    setCourseCode(s.courseCode);
    setTitle(s.title);
    setSubject(s.subject);
    setLectureText(s.text);
    setUploadedDocMeta(null);
    toast.success(`Loaded sample: ${s.title}`);
  };

  const handleUploadLectureFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setIsExtracting(true);
    try {
      const extracted = await extractForAplus(file, { legacyFallback: extractFileText });
      if (!extracted.text || extracted.text.trim().split(/\s+/).filter(Boolean).length < 15) {
        toast.error("File contained too little readable text (at least 15 words required).");
        return;
      }
      setLectureText(extracted.text);
      const baseTitle = file.name
        .replace(/\.[^/.]+$/, "")
        .replace(/[_-]+/g, " ")
        .trim();
      if (baseTitle) setTitle(baseTitle);
      const detectedLanguage = /[\u1200-\u137F]/.test(extracted.text) ? "am" : "en";
      setUploadedDocMeta({
        fileName: file.name,
        sizeBytes: file.size,
        mimeType: file.type || undefined,
        unitCount: extracted.unitCount,
        unitKind: extracted.unitKind,
        language: detectedLanguage,
        ocrPages: extracted.ocrPages,
      });
      toast.success(
        `Extracted ${extracted.text.split(/\s+/).filter(Boolean).length} words from ${file.name} (${extracted.unitCount} ${extracted.unitKind}s)`,
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not extract text from uploaded document.",
      );
    } finally {
      setIsExtracting(false);
    }
  };

  const handleSynthesizeCompleteEcosystem = async () => {
    if (!lectureText.trim() || lectureText.length < 50) {
      toast.error("Please enter at least 50 characters of lecture or syllabus text.");
      return;
    }
    if (!title.trim()) {
      toast.error("Please provide a course title.");
      return;
    }

    setIsGenerating(true);
    setCreatedSet(null);

    try {
      const res = await generateCompleteStudySetFn({
        data: {
          text: lectureText.trim().slice(0, 29_000),
          titleHint: title.trim(),
          subjectHint: subject,
        },
      });

      if (res?.ok && res.data) {
        const payload = res.data;
        const now = new Date().toISOString();
        const setId = `set-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
        const titleTrim = title.trim();
        const codeTrim = courseCode.trim() || "GEN 1000";
        const notes = payload.notes || {
          summary: lectureText.slice(0, 300),
          keyConcepts: [],
          definitions: [],
          formulasAndRules: [],
          studyTips: [],
        };
        const newSet: StudySet = {
          id: setId,
          title: titleTrim,
          courseCode: codeTrim,
          subject,
          description:
            notes.summary || `Comprehensive AI study set generated from ${titleTrim} lecture text.`,
          sources: [
            {
              id: `src-${Date.now()}`,
              title: uploadedDocMeta?.fileName || `${titleTrim} Lecture Transcript`,
              type: uploadedDocMeta ? "pdf" : "notes",
              filename: uploadedDocMeta?.fileName,
              sizeBytes: uploadedDocMeta?.sizeBytes,
              contentSnippet: lectureText.slice(0, 1500),
              fullText: lectureText,
              uploadedAt: now,
            },
          ],
          flashcards:
            payload.flashcards?.map((fc, i) => ({
              id: `fc-${Date.now()}-${i}`,
              front: fc.front,
              back: fc.back,
              topic: fc.topic || titleTrim,
              mastery: "unfamiliar" as const,
              reviewCount: 0,
            })) || [],
          quizzes:
            payload.quizzes?.map((qz, i) => ({
              id: `qz-${Date.now()}-${i}`,
              question: qz.question,
              options: qz.options,
              correctIndex: qz.correctIndex ?? 0,
              explanation: qz.explanation || "Curriculum explanation.",
              topic: qz.topic || titleTrim,
              difficulty: qz.difficulty || ("medium" as const),
            })) || [],
          writtenTests:
            payload.writtenTests?.map((wt, i) => ({
              id: `wt-${Date.now()}-${i}`,
              prompt: wt.prompt,
              modelAnswer: wt.modelAnswer,
              keyRubricPoints: wt.keyRubricPoints || ["Concept accuracy", "Key examples"],
              topic: wt.topic || titleTrim,
              marks: 10,
            })) || [],
          fillBlanks:
            payload.fillBlanks?.map((fb, i) => ({
              id: `fb-${Date.now()}-${i}`,
              sentenceWithBlank: fb.sentenceWithBlank,
              blankAnswer: fb.blankAnswer,
              acceptedAlternatives: (fb as { acceptedAlternatives?: string[] })
                .acceptedAlternatives || [fb.blankAnswer],
              hint: fb.hint,
              explanation: fb.explanation || "Curriculum terminology.",
              topic: fb.topic || titleTrim,
            })) || [],
          notes,
          overview: synthesizeDefaultOverview({
            title: titleTrim,
            courseCode: codeTrim,
            subject,
            notes,
          }),
          cheatSheet: synthesizeDefaultCheatSheet({ title: titleTrim, subject, notes }),
          podcast: payload.podcast,
          weakTopics: [],
          progress: {
            overallPct: 0,
            flashcardsMastered: 0,
            quizAccuracyPct: 0,
            writtenTestsCompleted: 0,
            fillBlanksCompleted: 0,
            lastStudiedMode: "notes",
          },
          isFavorite: false,
          isArchived: false,
          isShared: true,
          createdAt: now,
          updatedAt: now,
          lastStudiedAt: now,
        };

        const saved = await saveSet(newSet);
        if (!saved.ok) {
          toast.error(saved.error);
          return;
        }
        if (uploadedDocMeta) {
          await saveAiStudyDocumentFn({
            data: {
              studySetId: setId,
              fileName: uploadedDocMeta.fileName,
              sizeBytes: Math.max(1, uploadedDocMeta.sizeBytes),
              mimeType: uploadedDocMeta.mimeType,
              sha256: hashText(lectureText),
              extractedText: lectureText,
              unitCount: uploadedDocMeta.unitCount,
              unitKind: uploadedDocMeta.unitKind,
              language: uploadedDocMeta.language,
              ocrPages: uploadedDocMeta.ocrPages,
            },
          }).catch(() => {});
        }
        setCreatedSet(newSet);
        toast.success(`Successfully synthesized and saved "${newSet.title}" to Postgres!`);
      } else {
        toast.error(
          res && "reason" in res && res.reason
            ? String(res.reason)
            : "Generation failed. Check AI provider credentials.",
        );
      }
    } catch (err: unknown) {
      console.error("Lecture ingestion error:", err);
      toast.error(err instanceof Error ? err.message : "Failed to synthesize study set.");
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* ── Top Visual Header ── */}
      <div className="flex flex-col gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-indigo-500/10 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
            <Zap className="size-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-serif text-base font-bold text-slate-900 dark:text-white">
                1-Click Lecture Ingestion & 8-in-1 Study Ecosystem Synthesizer
              </h3>
              <Badge className="bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 border-indigo-200">
                Automated Pipeline
              </Badge>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Transform raw lecture notes, PDF slide text, or syllabus chapters into complete Notes,
              Flashcards, MCQs, Rubric Assessments, and Cloze questions in a single operation.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleLoadSample("os")}
            className="rounded-xl text-xs"
          >
            Load CS Sample
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleLoadSample("circuits")}
            className="rounded-xl text-xs"
          >
            Load Physics Sample
          </Button>
        </div>
      </div>

      {/* ── Main Ingestion Form ── */}
      <Card className="rounded-3xl border-slate-200 dark:border-slate-800 p-6 space-y-5 bg-white dark:bg-slate-900">
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <Label className="text-xs font-bold">Course Code</Label>
            <Input
              value={courseCode}
              onChange={(e) => setCourseCode(e.target.value)}
              placeholder="e.g. COSC 3012, PHYS 1011"
              className="mt-1 text-xs rounded-xl"
              required
            />
          </div>

          <div>
            <Label className="text-xs font-bold">Subject / Department</Label>
            <Select value={subject} onValueChange={setSubject}>
              <SelectTrigger className="mt-1 h-9 text-xs rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SUBJECT_OPTIONS.map((sub) => (
                  <SelectItem key={sub} value={sub} className="text-xs">
                    {sub}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label className="text-xs font-bold">Course / Chapter Title</Label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Operating Systems: Virtual Memory"
              className="mt-1 text-xs rounded-xl"
              required
            />
          </div>
        </div>

        {/* Upload PDF/PPTX/DOCX/TXT Document */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-sky-300 bg-sky-50/50 dark:border-sky-800 dark:bg-sky-950/20 px-4 py-3">
          <div className="text-xs">
            <p className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Upload className="size-3.5 text-sky-600" />
              Upload PDF, PowerPoint, Word, or TXT Lecture File
            </p>
            <p className="text-[11px] text-slate-500">
              {uploadedDocMeta
                ? `Loaded: ${uploadedDocMeta.fileName} (${uploadedDocMeta.unitCount} ${uploadedDocMeta.unitKind}s)`
                : "Validates file headers and extracts text automatically before synthesis."}
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50">
            {isExtracting ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Upload className="size-3.5" />
            )}
            {isExtracting ? "Extracting…" : "Browse Document"}
            <input
              type="file"
              accept=".pdf,.ppt,.pptx,.doc,.docx,.txt"
              onChange={(e) => void handleUploadLectureFile(e)}
              className="sr-only"
            />
          </label>
        </div>

        {/* Text Input Area */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-bold">
              Lecture Notes, Textbook Excerpt, or Slide Transcripts
            </Label>
            <span className="text-[11px] font-mono text-slate-400">
              {wordCount} words · {charCount} characters
            </span>
          </div>

          <Textarea
            value={lectureText}
            onChange={(e) => setLectureText(e.target.value)}
            rows={10}
            placeholder="Paste complete lecture transcript, syllabus chapter, textbook section, or professor's notes here..."
            className="rounded-2xl text-xs leading-relaxed font-mono"
          />
        </div>

        {/* Action Button */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Sparkles className="size-4 text-amber-500" />
            <span>
              Powered by <strong>Google Gemini / Active AI</strong>. Yields 8 fully functional
              modules ready for students on{" "}
              <code className="text-blue-600 font-semibold">/ai-study</code>.
            </span>
          </div>

          <Button
            type="button"
            disabled={isGenerating}
            onClick={handleSynthesizeCompleteEcosystem}
            className="rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white font-bold text-xs gap-2 py-5 px-6 shadow-md"
          >
            {isGenerating ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Synthesizing 8-in-1 Study Ecosystem...
              </>
            ) : (
              <>
                <Zap className="size-4 text-amber-300" />
                Synthesize Complete 8-in-1 Study Ecosystem
              </>
            )}
          </Button>
        </div>
      </Card>

      {/* ── Generated Result Success Card ── */}
      {createdSet && (
        <Card className="rounded-3xl border-2 border-emerald-400 bg-emerald-50/40 p-6 space-y-4 dark:border-emerald-800 dark:bg-emerald-950/20 animate-in fade-in zoom-in-95 duration-200">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-emerald-200 dark:border-emerald-800/60 pb-4">
            <div className="flex items-center gap-3">
              <div className="flex size-11 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-xs">
                <CheckCircle2 className="size-6" />
              </div>
              <div>
                <h4 className="font-serif text-lg font-bold text-emerald-950 dark:text-emerald-200">
                  {createdSet.courseCode}: {createdSet.title}
                </h4>
                <p className="text-xs text-emerald-800 dark:text-emerald-300">
                  Study ecosystem successfully synthesized and registered in the university catalog!
                </p>
              </div>
            </div>

            <a
              href={`/ai-study?set=${createdSet.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 transition shadow-xs"
            >
              Open in /ai-study
              <ExternalLink className="size-3.5" />
            </a>
          </div>

          {/* Module Breakdown Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center">
            <div className="rounded-xl bg-white dark:bg-slate-900 p-3 border border-emerald-200/80 dark:border-emerald-900">
              <span className="block font-mono text-lg font-extrabold text-blue-600">✓ Notes</span>
              <span className="text-[10px] text-slate-500">7-Part Monograph</span>
            </div>
            <div className="rounded-xl bg-white dark:bg-slate-900 p-3 border border-emerald-200/80 dark:border-emerald-900">
              <span className="block font-mono text-lg font-extrabold text-amber-600">
                {createdSet.flashcards?.length || 0} Cards
              </span>
              <span className="text-[10px] text-slate-500">3D Flashcards</span>
            </div>
            <div className="rounded-xl bg-white dark:bg-slate-900 p-3 border border-emerald-200/80 dark:border-emerald-900">
              <span className="block font-mono text-lg font-extrabold text-purple-600">
                {createdSet.quizzes?.length || 0} MCQs
              </span>
              <span className="text-[10px] text-slate-500">Exam Quiz Bank</span>
            </div>
            <div className="rounded-xl bg-white dark:bg-slate-900 p-3 border border-emerald-200/80 dark:border-emerald-900">
              <span className="block font-mono text-lg font-extrabold text-emerald-600">
                {createdSet.writtenTests?.length || 0} Written
              </span>
              <span className="text-[10px] text-slate-500">Rubric Assessments</span>
            </div>
            <div className="rounded-xl bg-white dark:bg-slate-900 p-3 border border-emerald-200/80 dark:border-emerald-900">
              <span className="block font-mono text-lg font-extrabold text-teal-600">
                {createdSet.fillBlanks?.length || 0} Cloze
              </span>
              <span className="text-[10px] text-slate-500">Fill in Blanks</span>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
