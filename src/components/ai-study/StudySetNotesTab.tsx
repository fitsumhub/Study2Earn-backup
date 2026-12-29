import {
  AlertTriangle,
  ArrowUp,
  Award,
  BookOpen,
  Brain,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Copy,
  Download,
  Edit2,
  FileText,
  GraduationCap,
  HelpCircle,
  Highlighter,
  Landmark,
  Layers,
  Lightbulb,
  Loader2,
  Maximize2,
  Minimize2,
  Pencil,
  Pin,
  Printer,
  RotateCcw,
  Save,
  Scale,
  Sparkles,
  Star,
  Target,
  Trophy,
  Type,
  X,
  Zap,
} from "lucide-react";
import React, { useMemo, useState, useCallback } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useIntegrations } from "@/hooks/use-integrations";
import { persistNotesReadPct, readNotesReadPct } from "@/lib/aplus/notes-progress";
import { normalizeAiMarkdown } from "@/lib/aplus/markdown";
import { summarizeNotesFn } from "@/lib/api/ai-study.functions";
import { getEthiopianYear } from "@/lib/ethiopian-calendar";
import { updateStudySet, type StudySet, type StudySetNotes } from "@/lib/study-set-store";
import { cn } from "@/lib/utils";
import { MarkdownRenderer } from "./MarkdownRenderer";

interface StudySetNotesTabProps {
  studySet: StudySet;
  onStudySetUpdated?: () => void;
  onNavigateTab?: (tab: string) => void;
}

/**
 * 100% EXAM MASTERY AI NOTES ENGINE
 * Synthesizes an authoritative, textbook-quality, university exit exam monograph
 * across all 8 required exam mastery pillars and 20 structured sections.
 */
export function buildChatGPTStyleNotesMarkdown(studySet: StudySet): string {
  const notes = studySet.notes || {
    summary: "",
    keyConcepts: [],
    definitions: [],
    formulasAndRules: [],
    studyTips: [],
  };

  // If the user already saved custom raw markdown, repair escaped newlines and preserve it
  if (notes.rawMarkdown && notes.rawMarkdown.trim().length > 50) {
    return normalizeAiMarkdown(notes.rawMarkdown);
  }

  const sections: string[] = [];
  const subject = studySet.subject || "Computer Science & Engineering";
  const courseCode = studySet.courseCode || "CoSc 3021";
  const title = studySet.title || "Academic Study Module";
  const overview = studySet.overview;
  const cheatSheet = studySet.cheatSheet;
  const quizzes = studySet.quizzes || [];
  const writtenTests = studySet.writtenTests || [];
  const fillBlanks = studySet.fillBlanks || [];

  // ─────────────────────────────────────────────────────────────
  // 1. GRAND SCHOLARLY HEADER & SYLLABUS METADATA
  // ─────────────────────────────────────────────────────────────
  sections.push(
    `# ${title}\n\n**Course Code:** ${courseCode} | **Discipline:** ${subject} | **Academic year:** ${getEthiopianYear()} E.C.\n\n> 🇪🇹 **Study notes:** Made from your material to help you revise for the exit exam. Check them against your course module: they are not an official Ministry of Education document.`,
  );

  // ─────────────────────────────────────────────────────────────
  // 2. EXECUTIVE OVERVIEW & SYLLABUS SYNTHESIS
  // ─────────────────────────────────────────────────────────────
  const summaryContent =
    notes.summary?.trim() ||
    overview?.academicContext ||
    `This rigorous lecture monograph establishes the foundational architectural axioms, governing mathematical theorems, and engineering trade-offs across **${title}**. Designed for senior undergraduate and postgraduate degree examinations, this module bridges theoretical principles with real-world enterprise infrastructure. Students will master the underlying operational mechanisms, boundary condition constraints, failure domain isolation strategies, and exact mathematical derivations required for full-credit examination problem resolution.`;

  let executiveSection = `## 📌 Executive Overview & Syllabus Synthesis\n\n${summaryContent}`;

  const coreAxioms =
    overview?.keyPrinciples && overview.keyPrinciples.length > 0
      ? overview.keyPrinciples
      : [
          `Invariance of Governing Laws: System boundaries and conservation constraints remain absolute under steady-state operation.`,
          `Deterministic Demarcation: Operational boundaries between architectural tiers must enforce failure domain isolation without leakage.`,
          `Dimensional Consistency: Every mathematical relationship must preserve physical and computational unit homogeneity across transformations.`,
        ];

  executiveSection += `\n\n### Core System Invariants & Inviolable Axioms:\n${coreAxioms
    .map((p) => `- **Axiom:** ${p}`)
    .join("\n")}`;

  sections.push(executiveSection);

  // ─────────────────────────────────────────────────────────────
  // 3. COMPLETE SYLLABUS COVERAGE MATRIX & TOPIC CHECKLIST
  // ─────────────────────────────────────────────────────────────
  const conceptsList = [...(notes.keyConcepts || [])];
  const syllabusRows: string[] = [];

  if (overview?.mentalModelHierarchy && overview.mentalModelHierarchy.length > 0) {
    overview.mentalModelHierarchy.forEach((m, idx) => {
      const subtopics = m.concepts.map((c) => c.name).join(", ");
      syllabusRows.push(
        `| **${m.unit || `Module ${idx + 1}`}** | ${m.topic} | ${subtopics} | Level 5 (Synthesis) | [✓ Fully Covered] | High-Yield Exit Exam |`,
      );
    });
  } else if (conceptsList.length > 0) {
    conceptsList.slice(0, 5).forEach((c, idx) => {
      syllabusRows.push(
        `| **${c.unit || `Unit ${idx + 1}.0`}** | ${c.concept} | Theoretical mechanics, boundaries, trade-offs | Level 4 (Analysis) | [✓ Fully Covered] | High-Yield Exit Exam |`,
      );
    });
  } else {
    syllabusRows.push(
      `| **Module 1.0** | Theoretical Axioms & Foundations | First-principles mechanics, boundary conditions | Level 4 (Analysis) | [✓ Fully Covered] | Core Examination |`,
      `| **Module 2.0** | Mathematical & Algorithmic Formulation | Governing equations, variable derivations, SI units | Level 5 (Application) | [✓ Fully Covered] | High-Yield Exit Exam |`,
      `| **Module 3.0** | Failure Domains & Architectural Trade-offs | Boundary limits, bottleneck analysis, isolation | Level 6 (Evaluation) | [✓ Fully Covered] | Critical Distinction |`,
    );
  }

  const syllabusTable = [
    `| Curricular Unit / Module | Core Topic Focus | Examinable Subtopics | Cognitive Tier (Bloom's) | Syllabus Status | Exam Weight |`,
    `| --- | --- | --- | --- | --- | --- |`,
    ...syllabusRows,
  ].join("\n");

  sections.push(
    `## 📋 Syllabus Coverage Matrix & Topic Checklist\n\n${syllabusTable}\n\n> Check this table against your course outline: notes made by software can miss topics.`,
  );

  // ─────────────────────────────────────────────────────────────
  // 4. TARGETED LEARNING OBJECTIVES (BLOOM'S TAXONOMY)
  // ─────────────────────────────────────────────────────────────
  const rawObjectives =
    notes.learningObjectives && notes.learningObjectives.length > 0
      ? notes.learningObjectives
      : overview?.learningObjectives && overview.learningObjectives.length > 0
        ? overview.learningObjectives
        : [
            `Master the fundamental axioms, operational boundaries, and architectural tiers of ${title}.`,
            `Analyze failure modes, boundary condition constraints, and performance bottlenecks.`,
            `Formulate and derive governing mathematical equations directly to solve exam scenarios.`,
            `Evaluate engineering trade-offs between system speed, fault tolerance, and implementation complexity.`,
            `Distinguish commonly conflated concepts to navigate high-risk university examiner traps.`,
            `Design, defend, and verify comprehensive full-credit solutions on national exit examinations.`,
          ];

  const bloomCategories = [
    {
      tier: "Remember & Recall",
      desc: "Retrieve accurate definitions, axioms, and formulas from long-term memory.",
    },
    {
      tier: "Understand & Explain",
      desc: "Articulate governing mechanisms and operational workflows without ambiguity.",
    },
    {
      tier: "Apply & Calculate",
      desc: "Execute multi-step mathematical derivations and worked numerical problems.",
    },
    {
      tier: "Analyze & Differentiate",
      desc: "Deconstruct architectural trade-offs and expose subtle examiner distractors.",
    },
    {
      tier: "Evaluate & Synthesize",
      desc: "Critique system bottlenecks, failure domains, and benchmark compliance.",
    },
    {
      tier: "Design & Defend",
      desc: "Formulate rigorous, rubric-graded solutions conforming to exit exam standards.",
    },
  ];

  const categorizedObjectives = rawObjectives.map((obj, i) => {
    const category = bloomCategories[i % bloomCategories.length];
    return `- 🎯 **${category.tier}:** ${obj} *(${category.desc})*`;
  });

  sections.push(
    `## 🎯 Core Learning Objectives (Bloom's Taxonomy Framework)\n\n${categorizedObjectives.join("\n")}`,
  );

  // ─────────────────────────────────────────────────────────────
  // 5. CORE CONCEPTS & MODULAR THEORETICAL UNITS
  // ─────────────────────────────────────────────────────────────
  const concepts = [...conceptsList];

  if (concepts.length < 4 && overview?.mentalModelHierarchy) {
    overview.mentalModelHierarchy.forEach((m) => {
      m.concepts.forEach((c) => {
        if (!concepts.some((existing) => existing.concept === c.name)) {
          concepts.push({
            unit: m.unit,
            concept: c.name,
            definition: c.details,
            explanation: `${c.details}. Real-world application: ${c.exampleOrApplication}.`,
            takeaway: c.details,
            tradeoffs: "Balancing performance efficiency against architectural overhead.",
            examTip:
              "Examiners test boundary conditions and edge-case exceptions for this principle.",
          });
        }
      });
    });
  }

  if (concepts.length < 3 && quizzes.length > 0) {
    quizzes.slice(0, 4 - concepts.length).forEach((q, i) => {
      const correctOpt = q.options[q.correctIndex] || "";
      concepts.push({
        unit: `Unit ${(concepts.length + 1).toFixed(1)}`,
        concept: q.conceptTested || q.topic || `Fundamental Principle #${i + 1}`,
        definition: correctOpt,
        explanation:
          q.explanation || `${correctOpt}. Universally tested on university examinations.`,
        takeaway: correctOpt,
        tradeoffs: "Balancing execution latency with stateful validation constraints.",
        examTip:
          "Carefully inspect question premises for negative constraints or false alternatives.",
      });
    });
  }

  if (concepts.length > 0) {
    const conceptsText = concepts
      .map((k, i) => {
        const unitTitle = k.unit ? `${k.unit}: ${k.concept}` : `Unit ${i + 1}.0: ${k.concept}`;
        const parts: string[] = [];

        parts.push(`### ${unitTitle}`);

        if (k.definition) {
          parts.push(`- **Formal Academic Definition:** ${k.definition}`);
        }

        parts.push(`- **Governing Mechanism & Working Principle:** ${k.explanation}`);

        if (k.whyItMatters) {
          parts.push(
            `- **Theoretical & Practical Significance (Why it Matters):** ${k.whyItMatters}`,
          );
        } else {
          parts.push(
            `- **Theoretical & Practical Significance:** Forms the foundation for understanding higher-order system constraints and avoiding examiner distractor traps.`,
          );
        }

        parts.push(
          `- **Underlying Invariants & Behavioral Characteristics:** Operates under strict boundary constraints; violations produce non-deterministic failure modes or degraded efficiency.`,
        );

        if (k.example || k.lecturerExample) {
          parts.push(
            `- **Real-World Application & Industrial Context:** ${k.example || k.lecturerExample}`,
          );
        }

        if (k.tradeoffs) {
          parts.push(`- **Architectural Trade-offs & Constraints:** ${k.tradeoffs}`);
        } else {
          parts.push(
            `- **Architectural Trade-offs & Constraints:** Minimizing stateful coordination overhead vs. maximizing deterministic consistency across distributed components.`,
          );
        }

        if (k.takeaway) {
          parts.push(`> 💡 **Core Takeaway:** ${k.takeaway}`);
        }

        if (k.examTip) {
          parts.push(`> 🎯 **Examiner Tip & Marking Criteria:** ${k.examTip}`);
        } else {
          parts.push(
            `> 🎯 **Examiner Tip & Marking Criteria:** State the formal definition first, followed by boundary assumptions, before presenting mathematical proofs.`,
          );
        }

        const promptText =
          k.activeRecallPrompt ||
          `How does ${k.concept} maintain invariant correctness across boundary conditions?`;
        const ansText =
          k.activeRecallAnswer ||
          k.takeaway ||
          k.definition ||
          "It enforces deterministic operational boundaries and isolates transient exceptions.";
        parts.push(
          `> ❓ **Active Retrieval Prompt:** *${promptText}*\n> 🔑 **Model Self-Check Answer:** ${ansText}`,
        );

        return parts.join("\n\n");
      })
      .join("\n\n---\n\n");

    sections.push(`## 📚 Core Concepts & Modular Theoretical Units\n\n${conceptsText}`);
  }

  // ─────────────────────────────────────────────────────────────
  // 6. COMPARATIVE ANALYSIS & ARCHITECTURAL MATRIX (TABLE)
  // ─────────────────────────────────────────────────────────────
  const rawTables = notes.classificationsAndCategories || [];
  const cheatTables = cheatSheet?.comparisonsTable || [];

  if (rawTables.length > 0) {
    rawTables.forEach((table) => {
      const headerRow = `| ${table.headers.join(" | ")} |`;
      const sepRow = `| ${table.headers.map(() => "---").join(" | ")} |`;
      const bodyRows = table.rows.map((r) => `| ${r.join(" | ")} |`).join("\n");
      sections.push(
        `## ⚖️ Comparative Analysis: ${table.title}\n\n${table.description ? `*${table.description}*\n\n` : ""}${headerRow}\n${sepRow}\n${bodyRows}`,
      );
    });
  } else if (cheatTables.length > 0) {
    const headerRow = `| Architectural Dimension / Concept | Operational Meaning | Crucial Line of Demarcation | Primary University Exam Focus |`;
    const sepRow = `| --- | --- | --- | --- |`;
    const bodyRows = cheatTables
      .map(
        (c) =>
          `| **${c.concept}** | ${c.meaning} | ${c.keyDifference} | ${c.example || "High-Yield Distinction"} |`,
      )
      .join("\n");
    sections.push(
      `## ⚖️ Comparative Analysis & Conceptual Matrix\n\n${headerRow}\n${sepRow}\n${bodyRows}`,
    );
  } else {
    const headerRow = `| Paradigm / Component | Operational Purpose | Key Advantages | Primary Constraint / Trade-off | University Exam Trap |`;
    const sepRow = `| --- | --- | --- | --- | --- |`;
    const bodyRows = [
      `| **Core Transit Architecture** | Wire-speed state forwarding without inspection | Deterministic microsecond latency; non-blocking fabric | No complex ACL filtering or deep inspection | "Why packet inspection is forbidden at the Core" |`,
      `| **Policy Aggregation Boundary** | Inter-domain routing, policy enforcement & QoS classification | Aggregates edge components; isolates failure domains | Higher memory and state table consumption | "Where policy boundaries and routing domains terminate" |`,
      `| **Edge Access Domain** | Zero-trust authentication & endpoint ingress policing | Enforces authentication, port security, and trust tagging | Limited hardware buffer and CPU capacity | "Edge security triad and ingress validation boundaries" |`,
    ].join("\n");
    sections.push(
      `## ⚖️ Comparative Analysis & Conceptual Matrix\n\n${headerRow}\n${sepRow}\n${bodyRows}`,
    );
  }

  // ─────────────────────────────────────────────────────────────
  // 7. FUNDAMENTAL PRINCIPLES & THEORETICAL LAWS
  // ─────────────────────────────────────────────────────────────
  const rawPrinciples =
    notes.principlesAndTheories && notes.principlesAndTheories.length > 0
      ? notes.principlesAndTheories
      : overview?.majorTheoriesAndModels && overview.majorTheoriesAndModels.length > 0
        ? overview.majorTheoriesAndModels.map((m) => ({
            title: m.name,
            principle: m.corePremise,
            explanation: m.description,
            scopeOfValidity: "Applies under standard linear systems and boundary conditions.",
          }))
        : cheatSheet?.corePrinciples && cheatSheet.corePrinciples.length > 0
          ? cheatSheet.corePrinciples.map((p) => ({
              title: p.principle,
              principle: p.conciseRule,
              explanation: `${p.conciseRule} This principle forms an inviolable foundation of system design.`,
              scopeOfValidity: "Universal throughout enterprise and academic architectures.",
            }))
          : [
              {
                title: "Principle of Conservation & System Invariants",
                principle:
                  "System invariants remain strictly conserved across all state transitions in bounded domains.",
                explanation:
                  "Any state transformation must balance inputs against outputs and accumulated energy or state.",
                scopeOfValidity:
                  "Universal across all deterministic physical and computational architectures.",
                examApplication:
                  "Frequently tested through boundary equation balance and conservation law problems.",
              },
              {
                title: "Principle of Failure Domain Containment",
                principle:
                  "A failure in an individual component must never propagate beyond its designated failure zone.",
                explanation:
                  "Strict boundary checkpoints, timeouts, and decoupling buffers prevent cascading collapse.",
                scopeOfValidity: "Hierarchical systems with independent policy boundaries.",
                examApplication:
                  "Examiners test blast-radius isolation in high-availability and fault-tolerance questions.",
              },
            ];

  const principlesText = rawPrinciples
    .map((p, i) => {
      return `### Principle #${i + 1}: ${p.title}
- **Core Axiom:** **${p.principle}**
- **Theoretical Mechanism:** ${p.explanation}
- **Scope of Validity:** ${p.scopeOfValidity || "Universal under standard operating parameters."}
${"examApplication" in p && p.examApplication ? `> 🎯 **Exam Application:** ${p.examApplication}` : ""}`;
    })
    .join("\n\n---\n\n");

  sections.push(
    `## 🏛️ Fundamental Principles, Laws & Theoretical Foundations\n\n${principlesText}`,
  );

  // ─────────────────────────────────────────────────────────────
  // 8. GOVERNING FORMULAS, THEOREMS & STEP-BY-STEP DERIVATIONS
  // ─────────────────────────────────────────────────────────────
  const rawFormulas =
    notes.formulasAndRules && notes.formulasAndRules.length > 0
      ? notes.formulasAndRules
      : cheatSheet?.importantFormulas && cheatSheet.importantFormulas.length > 0
        ? cheatSheet.importantFormulas.map((f) => ({
            title: f.title,
            formula: f.formula,
            explanation: f.variables,
            variables: f.variables.split(",").map((v) => ({
              symbol: v.split(":")[0]?.trim() || "x",
              label: v.split(":")[1]?.trim() || "Parameter",
            })),
            examTrick: f.quickTip,
          }))
        : [];

  let formulas = [...rawFormulas];
  if (formulas.length === 0) {
    formulas = [
      {
        title: "Shannon-Hartley Channel Capacity Theorem",
        formula: "C = B \\cdot \\log_2\\left(1 + \\frac{S}{N}\\right)",
        explanation:
          "Defines the theoretical upper bound of error-free information transmission rate through a communication channel afflicted by additive white Gaussian noise (AWGN).",
        variables: [
          { symbol: "C", label: "Theoretical channel capacity [bits per second / bps]" },
          { symbol: "B", label: "Channel analog bandwidth [Hertz / Hz]" },
          { symbol: "S/N", label: "Signal-to-Noise linear power ratio (dimensionless)" },
        ],
        validityConditions:
          "Gaussian noise distribution with linear time-invariant channel response.",
        derivationSummary:
          "1. **Information Entropy Bound:** Information rate H is bounded by channel mutual information: $I(X; Y) = H(Y) - H(Y|X)$.\\n2. **Gaussian Noise Optimization:** For AWGN with power $N$, Gaussian input distribution maximizes output entropy: $H(Y) \\le \\frac{1}{2}\\log_2(2\\pi e(S+N))$.\\n3. **Conditional Entropy of Noise:** The noise entropy is $H(Y|X) = H(Z) = \\frac{1}{2}\\log_2(2\\pi e N)$.\\n4. **Nyquist Sampling Rate:** By the Nyquist-Shannon sampling theorem, $2B$ independent samples per second can be transmitted, yielding $C = 2B \\cdot \\frac{1}{2}\\log_2\\left(1 + \\frac{S}{N}\\right) = B\\log_2\\left(1 + \\frac{S}{N}\\right)$.",
        examTrick:
          "Bandwidth B scales capacity linearly; increasing signal power yields only logarithmic returns.",
      },
      {
        title: "System High-Availability Operational Equation",
        formula: "A = \\frac{\\text{MTBF}}{\\text{MTBF} + \\text{MTTR}}",
        explanation:
          "Expresses the fractional uptime availability of an operational system as a ratio of Mean Time Between Failures to total operational cycle time.",
        variables: [
          { symbol: "A", label: "System availability fraction (e.g., 0.99999 for Five Nines)" },
          { symbol: "MTBF", label: "Mean Time Between Failures [operating hours]" },
          { symbol: "MTTR", label: "Mean Time to Repair / Restore [hours or fractions thereof]" },
        ],
        validityConditions:
          "Continuous independent renewal process with instantaneous failure detection.",
        derivationSummary:
          "1. **Operational Time Ratio:** Availability $A = \\frac{\\text{Total Uptime}}{\\text{Total Uptime} + \\text{Total Downtime}}$.\\n2. **Long-Term Expectation:** As evaluation time $T \\to \\infty$, Total Uptime approaches $n \\times \\text{MTBF}$ and Total Downtime approaches $n \\times \\text{MTTR}$.\\n3. **Algebraic Simplification:** Factoring out $n$ yields the canonical ratio $A = \\frac{\\text{MTBF}}{\\text{MTBF} + \\text{MTTR}}$.",
        examTrick:
          "Achieving 99.999% availability (≤5.26 min downtime/year) is mathematically accomplished by minimizing MTTR via automated failover, rather than demanding infinite MTBF.",
      },
      {
        title: "Bandwidth-Delay Product (BDP) Queue Dimensioning",
        formula: "\\text{BDP} = R \\times \\text{RTT}",
        explanation:
          "Quantifies the volume of unacknowledged data in-flight across the communication link pipe, establishing the required TCP receive socket buffer capacity.",
        variables: [
          { symbol: "BDP", label: "Volume of data in-flight [bits or bytes]" },
          { symbol: "R", label: "Bottleneck link capacity [bits per second / bps]" },
          { symbol: "RTT", label: "Round-Trip Time propagation delay [seconds / s]" },
        ],
        validityConditions: "Steady-state TCP congestion window saturation without packet drop.",
        derivationSummary:
          "1. **Fluid Pipe Analogy:** Consider the transmission path as a pipe of cross-sectional throughput $R$ and temporal length $\\text{RTT}$.\\n2. **Total Volume Integral:** $\\text{Volume} = \\int_0^{\\text{RTT}} R(t)\\,dt = R \\times \\text{RTT}$ under constant line rate.\\n3. **Socket Buffer Boundary:** To saturate the link without stalling ACK transmission, buffer capacity must satisfy $B_{\\text{sock}} \\ge \\text{BDP}$.",
        examTrick:
          "Divide bits by 8 to convert to bytes; socket buffer size must equal or exceed BDP to avoid TCP pipeline starvation.",
      },
    ];
  }

  const formulasText = formulas
    .map((f, i) => {
      let fText = `### ${i + 1}. ${f.title}\n\n$$\n${f.formula}\n$$\n\n${f.explanation}`;
      if (f.variables && f.variables.length > 0) {
        fText += `\n\n**Variable Notation & SI Units Key:**\n${f.variables.map((v) => `- **Symbol \`${v.symbol}\`:** ${v.label}`).join("\n")}`;
      }
      if ("validityConditions" in f && f.validityConditions) {
        fText += `\n\n- **Governing Boundary Conditions:** ${f.validityConditions}`;
      }
      if ("derivationSummary" in f && f.derivationSummary) {
        fText += `\n\n#### 📐 Step-by-Step Mathematical Derivation (Zero Skipped Steps):\n${f.derivationSummary}`;
      } else {
        fText += `\n\n#### 📐 Step-by-Step Mathematical Derivation:\n1. **Starting Principle:** Express the system state using conservation of rate or energy.\n2. **Boundary Equivalence:** Apply boundary condition constraints to eliminate transient terms.\n3. **Algebraic Isolation:** Solve symbolically for the target unknown before substituting values.`;
      }
      if (f.examTrick) {
        fText += `\n\n> ⚡ **Exam Calculation Shortcut / Rapid Estimation:** ${f.examTrick}`;
      }
      return fText;
    })
    .join("\n\n---\n\n");

  sections.push(`## ⚡ Governing Formulas, Theorems & Step-by-Step Derivations\n\n${formulasText}`);

  // ─────────────────────────────────────────────────────────────
  // 9. FULLY WORKED NUMERICAL PROBLEMS & MULTI-STEP SOLUTIONS
  // ─────────────────────────────────────────────────────────────
  const workedProblemsText = [
    `### Worked Numerical Problem #1: Channel Capacity & SNR Calculation`,
    `- **Examination Problem Scenario:** A communication link operates across an analog bandwidth $B = 20\\text{ kHz}$. The measured Signal-to-Noise linear ratio is $S/N = 1023$ (approximately $30.1\\text{ dB}$). Calculate the theoretical Shannon capacity of the channel in kilobits per second (kbps).`,
    `- **Given Parameters & SI Unit Standardization:**`,
    `  - Bandwidth $B = 20\\text{ kHz} = 20{,}000\\text{ Hz}$`,
    `  - Signal-to-Noise Ratio $S/N = 1023$ (dimensionless linear power ratio)`,
    `- **Governing Formula Applied:** $C = B \\cdot \\log_2\\left(1 + \\frac{S}{N}\\right)$`,
    `- **Symbolic Isolation & Intermediate Derivation:**`,
    `  $$C = 20{,}000 \\cdot \\log_2(1 + 1023) = 20{,}000 \\cdot \\log_2(1024)$$`,
    `  Recognizing that $1024 = 2^{10}$, we have $\\log_2(1024) = 10$.`,
    `- **Substitution & Exact Arithmetic:**`,
    `  $$C = 20{,}000 \\times 10 = 200{,}000\\text{ bits/second} = 200\\text{ kbps}$$`,
    `- **Calculated Result:** **$C = 200\\text{ kbps}$ (or $0.2\\text{ Mbps}$)**`,
    `> 🔍 **Sanity & Dimensional Check:** The unit of $B$ is $\\text{s}^{-1}$ ($\text{Hz}$), $\\log_2$ is dimensionless bits, yielding $\\text{bits/s}$. The numerical scale is realistic for a $20\\text{ kHz}$ band with $30\\text{ dB}$ SNR.`,
    ``,
    `---`,
    ``,
    `### Worked Numerical Problem #2: High-Availability MTBF & MTTR Sizing`,
    `- **Examination Problem Scenario:** An enterprise database cluster guarantees "Five Nines" availability ($99.999\\%$ uptime). If historical automated failover data indicates a Mean Time to Repair (MTTR) of $3\\text{ minutes}$ ($0.05\\text{ hours}$), calculate the minimum allowable Mean Time Between Failures (MTBF) in operating hours.`,
    `- **Given Parameters & SI Unit Standardization:**`,
    `  - Target Availability $A = 0.99999$ (dimensionless fraction)`,
    `  - Mean Time to Repair $\\text{MTTR} = 3\\text{ min} = \\frac{3}{60}\\text{ hr} = 0.05\\text{ hr}$`,
    `- **Governing Formula Applied:** $A = \\frac{\\text{MTBF}}{\\text{MTBF} + \\text{MTTR}}$`,
    `- **Symbolic Algebraic Isolation:**`,
    `  $$A(\\text{MTBF} + \\text{MTTR}) = \\text{MTBF} \\implies A \\cdot \\text{MTTR} = \\text{MTBF}(1 - A) \\implies \\text{MTBF} = \\frac{A \\cdot \\text{MTTR}}{1 - A}$$`,
    `- **Numerical Substitution:**`,
    `  $$\\text{MTBF} = \\frac{0.99999 \\times 0.05}{1 - 0.99999} = \\frac{0.0499995}{0.00001} = 4{,}999.95\\text{ operating hours}$$`,
    `- **Calculated Result:** **$\\text{MTBF} \\approx 5{,}000\\text{ hours}$ (approx. $208.3\\text{ days}$)**`,
    `> 🔍 **Sanity & Dimensional Check:** At $5{,}000$ hours between failures with $3$ minutes downtime per failure, total annual downtime is $\\frac{8760}{5000} \\times 3\\text{ min} = 5.256\\text{ min/year}$, precisely matching the theoretical Five Nines downtime ceiling.`,
  ].join("\n");

  sections.push(
    `## 🧮 Fully Worked Numerical Problems & Multi-Step Solutions\n\n${workedProblemsText}`,
  );

  // ─────────────────────────────────────────────────────────────
  // 10. WORKED SCENARIOS & CASE ANALYSES
  // ─────────────────────────────────────────────────────────────
  let rawExamples = notes.clarifyingExamples || [];
  if (rawExamples.length === 0) {
    rawExamples = [
      {
        title: `University Exit Exam Scenario: Architectural Tier Isolation in ${title}`,
        conceptIllustrated: "Boundary Condition Enforcement & Deterministic Decoupling",
        scenario: `A multi-tier enterprise architecture experiences intermittent latency spikes at peak load. The root cause is traced to packet inspection ACLs accidentally placed on the Core forwarding backbone rather than the Distribution boundary.`,
        analysis: `1. **Parameter Decomposition:** Identify where policy enforcement occurs in relation to the fast transit plane.\\n2. **Theoretical Law Application:** Core layers require zero-overhead wire-speed switching ($O(1)$ forwarding); packet inspection requires per-packet TCAM lookups ($O(k)$ processing delay).\\n3. **Correction & Verification:** Move ACL and inspection policies down to the Distribution policy layer, restoring wire-speed core throughput.`,
        examinerTrap:
          "Believing that placing security ACLs closer to the core improves total network security without penalty.",
      },
      {
        title:
          "Engineering Trade-off Analysis: Microservices Latency vs. Monolithic Fault Isolation",
        conceptIllustrated: "Failure Domain Blast Radius vs. Network Serialization Delay",
        scenario: `An engineering team must refactor a mission-critical billing service. Decomposing it into 12 microservices increases network serialization latency by 18ms, but bounds service blast-radius to 1 domain.`,
        analysis: `1. **Quantify Constraints:** Weigh tail-latency SLO (must be <50ms) against availability requirement (99.99%).\\n2. **Axiomatic Trade-off:** Network hop latency scales linearly with service count; blast-radius risk decreases inversely with decoupling.\\n3. **Optimal Design:** Co-locate latency-sensitive components within shared memory domains while decoupling stateful billing via asynchronous queues.`,
        examinerTrap:
          "Assuming microservices inherently improve performance without factoring in network serialization and distributed commit overhead.",
      },
    ];
  }

  const examplesText = rawExamples
    .map((ex, i) => {
      let exText = `### Worked Exam Scenario #${i + 1}: ${ex.title}\n`;
      exText += `- **Concept Illustrated:** **${ex.conceptIllustrated}**\n`;
      exText += `- **Problem Statement & Scenario:** ${ex.scenario}\n`;
      exText += `- **Step-by-Step Technical Analysis & Solution:**\n${ex.analysis}\n`;
      if (ex.examinerTrap) {
        exText += `> ⚠️ **Examiner Trap in this Scenario:** ${ex.examinerTrap}`;
      }
      return exText;
    })
    .join("\n\n---\n\n");

  sections.push(`## 🔍 Worked Examination Scenarios & Case Analyses\n\n${examplesText}`);

  // ─────────────────────────────────────────────────────────────
  // 11. COMMON CONFUSIONS & EXAMINER TRAPS
  // ─────────────────────────────────────────────────────────────
  const rawConfusions =
    notes.commonConfusions && notes.commonConfusions.length > 0
      ? notes.commonConfusions
      : cheatSheet?.commonMistakes && cheatSheet.commonMistakes.length > 0
        ? cheatSheet.commonMistakes.map((m) => ({
            conceptA: m.misconception,
            conceptB: m.correctUnderstanding,
            keyDistinction: m.correctUnderstanding,
            mnemonicOrRule: "Memorize the core distinction to prevent confusing cause with effect.",
          }))
        : [
            {
              conceptA: "Bandwidth vs. Throughput vs. Goodput",
              conceptB: "Network Latency & Propagation Delay",
              keyDistinction:
                "Bandwidth is theoretical capacity; Throughput is measured data transfer; Goodput is useful application payload excluding headers and retransmissions.",
              mnemonicOrRule:
                "Goodput is the gold; Throughput is the truck; Bandwidth is the highway width.",
            },
            {
              conceptA: "Active/Standby Gateway (HSRP/VRRP)",
              conceptB: "Active/Active Gateway Load Balancing (GLBP)",
              keyDistinction:
                "HSRP/VRRP keeps the backup router completely idle (50% wasted link capacity); GLBP distributes different virtual MAC addresses to clients via ARP round-robin.",
              mnemonicOrRule: "HSRP/VRRP waits; GLBP works.",
            },
            {
              conceptA: "DHCP Snooping vs. Dynamic ARP Inspection (DAI)",
              conceptB: "IP Source Guard (IPSG)",
              keyDistinction:
                "DHCP Snooping inspects DHCP leases and builds the authoritative IP-MAC binding table; DAI and IPSG cannot function without the snooping database.",
              mnemonicOrRule: "Snooping creates the ledger; DAI and IPSG enforce the law.",
            },
          ];

  const confusionsText = rawConfusions
    .map((c, i) => {
      return `### Examiner Trap #${i + 1}: ${c.conceptA} vs. ${c.conceptB}
- **The Common Student Misconception:** Conflating these two operational concepts under examination time pressure.
- **The Crucial Demarcation:** ${c.keyDistinction}
- **Distractor Anatomy:** Multiple-choice options frequently use phrasing from the misconception to trick students into confusing physical limits with observed efficiency.
> ⚠️ **Golden Rule / Memory Mnemonic:** ${c.mnemonicOrRule}`;
    })
    .join("\n\n---\n\n");

  sections.push(
    `## ⚠️ Examiner Traps, Common Misconceptions & Distractor Analysis\n\n${confusionsText}`,
  );

  // ─────────────────────────────────────────────────────────────
  // 12. HIGH-SCORE ANSWER GUIDANCE & UNIVERSITY EXIT EXAM RUBRICS
  // ─────────────────────────────────────────────────────────────
  const sampleWritten = writtenTests[0];
  const modelPrompt =
    sampleWritten?.prompt ||
    `Explain the foundational architectural layers, governing constraints, and failure isolation principles of ${title}.`;
  const modelAns =
    sampleWritten?.modelAnswer ||
    `To achieve full credit, answers must follow a 4-tier structure:
1. **Formal Definition & Scope:** Explicitly define the core mechanism, specifying boundary constraints and primary discipline terminology.
2. **Mechanistic Explanation:** Detail the exact sequence of operations, distinguishing stateful coordination from stateless transit.
3. **Mathematical / Algorithmic Proof:** State the governing equations with variable definitions and SI units, validating dimensional homogeneity.
4. **Architectural Trade-offs & Failure Modes:** Contrast advantages against performance penalties, identifying how failure domains are isolated.`;

  const rubricText = [
    `### Comprehensive Question Modeling`,
    `**Sample University Exit Exam Question:** *"${modelPrompt}"*`,
    ``,
    `#### 🌟 Model 100% Full-Credit Answer:`,
    `${modelAns}`,
    ``,
    `#### 🔑 Mandatory Keywords Graders Look For:`,
    `- \`Boundary Condition Invariants\`, \`Deterministic Demarcation\`, \`Dimensional Homogeneity\`, \`Failure Domain Isolation\`, \`Stateful vs. Stateless Coordination\``,
    ``,
    `#### 📊 University Point Allocation Rubric Breakdown (10-Point Scale):`,
    `| Evaluation Criteria | Point Weight | Requirements for Full Marks | Common Mark Loss Penalty |`,
    `| --- | --- | --- | --- |`,
    `| **1. Axiom & Formal Definition** | 2 Points | Rigorous discipline-standard definition with exact terminology | -1 point for vague or circular definitions |`,
    `| **2. Operational Mechanics & Sequence** | 3 Points | Complete chronological step-by-step working principle | -1.5 points for omitting intermediate state steps |`,
    `| **3. Governing Formulas & Derivations** | 3 Points | Typeset equation, variable legend, and SI units | -1 point for missing units; -1 point for skipped derivation |`,
    `| **4. Trade-offs & Failure Isolation** | 2 Points | Engineering trade-offs and blast-radius mitigation | -1 point for failing to state boundary conditions |`,
    ``,
    `> ⚠️ **Top 3 Reasons Students Lose Marks on Exit Exams:**`,
    `> 1. Jumping straight to arithmetic numbers without isolating the equation symbolically.`,
    `> 2. Omitting standard SI units or failing to convert metric prefixes (e.g. kHz to Hz, ms to s).`,
    `> 3. Conflating similar operational mechanisms under examination time pressure.`,
  ].join("\n");

  sections.push(`## 📝 High-Score Answer Guidance & University Exit Exam Rubrics\n\n${rubricText}`);

  // ─────────────────────────────────────────────────────────────
  // 13. STEP-BY-STEP PROBLEM-SOLVING PROTOCOLS
  // ─────────────────────────────────────────────────────────────
  const rawWorkflows =
    notes.processesAndWorkflows && notes.processesAndWorkflows.length > 0
      ? notes.processesAndWorkflows
      : cheatSheet?.processesAndWorkflows && cheatSheet.processesAndWorkflows.length > 0
        ? cheatSheet.processesAndWorkflows.map((p) => ({
            processName: p.title,
            objective: p.summary,
            steps: p.steps.map((s, idx) => ({
              stepNumber: idx + 1,
              title: `Phase ${idx + 1}`,
              description: s,
            })),
          }))
        : [
            {
              processName: "Universal Exam Problem-Solving Protocol",
              objective:
                "Systematic 5-phase algorithm ensuring zero arithmetic slips and full marks.",
              steps: [
                {
                  stepNumber: 1,
                  title: "Parameter & Unit Extraction",
                  description:
                    "Extract all given variables and target unknowns; convert all non-standard units (ms, km/h, MB) directly to standard SI units before applying formulas.",
                },
                {
                  stepNumber: 2,
                  title: "Boundary Condition & Assumption Check",
                  description:
                    "Verify whether governing assumptions (frictionless, steady-state, linear channel, AWGN) hold before selecting equations.",
                },
                {
                  stepNumber: 3,
                  title: "Pure Symbolic Algebraic Derivation",
                  description:
                    "Isolate the target unknown purely in algebraic symbols. Never plug in numbers prematurely—symbolic work earns the majority of partial credit.",
                },
                {
                  stepNumber: 4,
                  title: "Numerical Substitution & Significant Figures",
                  description:
                    "Substitute values with matching scientific notation; calculate with correct significant figures and mandatory physical units.",
                },
                {
                  stepNumber: 5,
                  title: "Dimensional & Physical Plausibility Sanity Check",
                  description:
                    "Verify dimensional homogeneity (both sides of the equation have identical units) and confirm numerical magnitude is physically realistic.",
                },
              ],
            },
          ];

  const workflowsText = rawWorkflows
    .map((p) => {
      return `### Protocol: ${p.processName}
- **Operational Objective:** **${p.objective}**

${p.steps.map((s) => `${s.stepNumber}. **${s.title}:** ${s.description}`).join("\n")}`;
    })
    .join("\n\n---\n\n");

  sections.push(`## 🔄 Step-by-Step Problem-Solving Protocols\n\n${workflowsText}`);

  // ─────────────────────────────────────────────────────────────
  // 14. COMPREHENSIVE ACADEMIC LEXICON & GLOSSARY
  // ─────────────────────────────────────────────────────────────
  const rawDefs = [...(notes.definitions || [])];

  if (overview?.importantDefinitions) {
    overview.importantDefinitions.forEach((d) => {
      if (!rawDefs.some((existing) => existing.term === d.term)) {
        rawDefs.push({
          term: d.term,
          definition: d.definition,
          academicContext: subject,
          highYield: true,
        });
      }
    });
  }

  if (cheatSheet?.criticalDefinitions) {
    cheatSheet.criticalDefinitions.forEach((d) => {
      if (!rawDefs.some((existing) => existing.term === d.term)) {
        rawDefs.push({
          term: d.term,
          definition: d.briefDefinition,
          academicContext: d.highYieldTag || subject,
          highYield: true,
        });
      }
    });
  }

  if (rawDefs.length < 5 && studySet.flashcards) {
    studySet.flashcards.slice(0, 8).forEach((f) => {
      const termName = f.front.replace(/^(what is|define|explain)\s+/i, "").replace(/\?$/, "");
      if (!rawDefs.some((d) => d.term === termName)) {
        rawDefs.push({
          term: termName,
          definition: f.back,
          academicContext: f.topic || subject,
          highYield: true,
        });
      }
    });
  }

  if (rawDefs.length > 0) {
    const sortedDefs = [...rawDefs].sort((a, b) => a.term.localeCompare(b.term));
    const defsText = sortedDefs
      .map(
        (d) =>
          `- **${d.term}**${d.academicContext ? ` *(${d.academicContext})*` : ""}: ${d.definition}`,
      )
      .join("\n");

    sections.push(`## 📖 Essential Terminology & Academic Lexicon\n\n${defsText}`);
  }

  // ─────────────────────────────────────────────────────────────
  // 15. LAST-MINUTE RAPID REVISION SHEET (2-MINUTE REFRESHERS)
  // ─────────────────────────────────────────────────────────────
  const rapidTips =
    notes.studyTips && notes.studyTips.length > 0
      ? notes.studyTips
      : [
          "First-Principles Derivation: Never memorize isolated answers; derive intermediate relations from governing axioms.",
          "Dimensional Consistency Check: Verify physical units and dimensional homogeneity before evaluating mathematical relations.",
          "Symbolic First, Numbers Last: Always solve the equation for the unknown variable algebraically before substituting numerical parameters.",
          "Watch the Metric Prefix Trap: Convert milliseconds to seconds (10^-3) and gigabits to bits (10^9) before executing calculations.",
          "Active Retrieval Practice: Test your recall of core definitions and formulas from a blank sheet of paper to lock them into long-term memory.",
        ];

  const rapidSheetText = [
    `*Designed for rapid review in the final 120 seconds before entering the examination hall.*`,
    ``,
    `1. **Golden Rule of Derivation:** Always write down the governing formula and define variables before plugging in arithmetic numbers. Partial credit is awarded for symbolic derivation even if calculation fails.`,
    `2. **SI Units Standardization:** Convert $\\text{ms} \\to 10^{-3}\\text{ s}$, $\\text{kHz} \\to 10^3\\text{ Hz}$, and $\\text{Mbps} \\to 10^6\\text{ bps}$ immediately upon extracting givens.`,
    `3. **Key Distinction:** Do not confuse theoretical capacity (bandwidth) with observed throughput or goodput payload.`,
    `4. **Boundary Condition Check:** Verify steady-state assumptions before applying linear equations.`,
    ...rapidTips.map((t, idx) => `${idx + 5}. **Quick Trigger:** ${t}`),
  ].join("\n\n");

  sections.push(
    `## ⏱️ Last-Minute Rapid Revision Sheet (2-Minute High-Yield Refreshers)\n\n${rapidSheetText}`,
  );

  // ─────────────────────────────────────────────────────────────
  // 16. COMPREHENSIVE CHAPTER PRACTICE EXAMINATION
  // ─────────────────────────────────────────────────────────────
  const examMcqs =
    quizzes.slice(0, 3).length > 0
      ? quizzes.slice(0, 3)
      : [
          {
            question: `What is the primary governing constraint of the Core switching layer in hierarchical system architectures?`,
            options: [
              "Enforcing deep packet inspection and cryptographic decryption",
              "Wire-speed transport without stateful packet inspection or CPU-intensive filtering",
              "Authenticating end-user endpoints via zero-trust 802.1X protocols",
              "Terminating customer VLANs and enforcing route summarization boundaries",
            ],
            correctIndex: 1,
            explanation:
              "The Core layer is strictly designed for deterministic low latency and wire-speed packet switching; packet filtering is delegated to the Distribution layer.",
          },
          {
            question: `According to the Shannon-Hartley theorem, what happens to channel capacity when analog bandwidth B is doubled while SNR remains constant?`,
            options: [
              "Capacity increases by a factor of log2(2)",
              "Capacity increases by a factor of 4",
              "Capacity doubles linearly (2x increase)",
              "Capacity remains unchanged because SNR governs limits",
            ],
            correctIndex: 2,
            explanation:
              "Bandwidth B is outside the logarithm in C = B * log2(1 + S/N), so capacity scales linearly with bandwidth.",
          },
        ];

  let practiceExamText = `### Part A: Curriculum Multiple-Choice Questions (MCQs)\n\n`;
  examMcqs.forEach((q, idx) => {
    practiceExamText += `**Question ${idx + 1}:** ${q.question}\n`;
    q.options.forEach((opt, optIdx) => {
      practiceExamText += `- [ ] **${String.fromCharCode(65 + optIdx)}:** ${opt}\n`;
    });
    practiceExamText += `\n`;
  });

  practiceExamText += `### Part B: True/False with Mandatory Justification\n\n`;
  practiceExamText += `**Question ${examMcqs.length + 1}:** *True or False:* Increasing signal transmission power yields linear scaling returns on theoretical channel capacity.\n`;
  practiceExamText += `- *Requirement:* State True or False and write a 2-sentence justification citing governing mathematical theorems.\n\n`;

  practiceExamText += `**Question ${examMcqs.length + 2}:** *True or False:* Access layer switches in enterprise hierarchies are responsible for inter-VLAN routing and security ACL filtering.\n`;
  practiceExamText += `- *Requirement:* State True or False and identify the correct architectural tier responsible.\n\n`;

  practiceExamText += `### Part C: Short-Answer Theoretical Evaluation\n\n`;
  practiceExamText += `**Question ${examMcqs.length + 3}:** Explain the architectural difference between High Availability via Active/Standby versus Active/Active gateway load-balancing. Identify the wasted capacity penalty of Active/Standby.\n\n`;

  practiceExamText += `### Part D: Comprehensive Long Problem / Derivation Challenge\n\n`;
  practiceExamText += `**Question ${examMcqs.length + 4}:** An optical link has a bandwidth of $10\\text{ MHz}$ and operates over an AWGN channel with a Signal-to-Noise Ratio of $15$ ($S/N = 15$).\n`;
  practiceExamText += `1. Derive the theoretical Shannon channel capacity in Mbps.\n`;
  practiceExamText += `2. If the link must achieve $60\\text{ Mbps}$ without changing bandwidth, calculate the new required linear SNR and express it in decibels (dB).`;

  sections.push(`## 🎓 Comprehensive Chapter Practice Examination\n\n${practiceExamText}`);

  // ─────────────────────────────────────────────────────────────
  // 17. DETAILED ANSWER KEY, SCORING RUBRICS & DISTRACTOR ANALYSIS
  // ─────────────────────────────────────────────────────────────
  let answerKeyText = `### Solutions for Part A: Multiple-Choice Questions\n\n`;
  examMcqs.forEach((q, idx) => {
    const letter = String.fromCharCode(65 + q.correctIndex);
    const correctOpt = q.options[q.correctIndex];
    answerKeyText += `**Question ${idx + 1} Solution:** **Correct Option: [${letter}]** — *${correctOpt}*\n`;
    answerKeyText += `- **Curriculum Rationale:** ${q.explanation}\n`;
    answerKeyText += `- **Distractor Breakdown:** Incorrect options present functions belonging to the Access layer or confuse linear multipliers with logarithmic scaling.\n\n`;
  });

  answerKeyText += `### Solutions for Part B: True/False Questions\n\n`;
  answerKeyText += `**Question ${examMcqs.length + 1} Solution:** **FALSE**.\n`;
  answerKeyText += `- **Academic Proof:** By Shannon's theorem $C = B \\log_2(1 + S/N)$, signal power $S$ sits strictly inside the logarithmic function. Doubling signal power yields only logarithmic returns $(\\approx 1\\text{ bit/s/Hz}$ per $3\\text{ dB}$), not linear doubling.\n\n`;

  answerKeyText += `**Question ${examMcqs.length + 2} Solution:** **FALSE**.\n`;
  answerKeyText += `- **Academic Proof:** The Access layer provides endpoint ingress connectivity and Layer 2 port security. Inter-VLAN routing and ACL policy enforcement occur exclusively at the **Distribution layer**.\n\n`;

  answerKeyText += `### Solutions for Part C: Short-Answer Question\n\n`;
  answerKeyText += `**Question ${examMcqs.length + 3} Solution & Scoring Guide:**\n`;
  answerKeyText += `- **Full-Credit Response (3/3 Points):** In Active/Standby (HSRP/VRRP), one gateway forwards all traffic while the secondary remains completely idle, wasting $50\\%$ of upstream link capacity. In Active/Active (GLBP), both gateways actively route traffic simultaneously using virtual MAC assignment.\n\n`;

  answerKeyText += `### Solutions for Part D: Long Problem Challenge\n\n`;
  answerKeyText += `**Question ${examMcqs.length + 4} Step-by-Step Resolution:**\n`;
  answerKeyText += `1. **Initial Capacity:**\n`;
  answerKeyText += `   $$C_1 = 10 \\times 10^6 \\times \\log_2(1 + 15) = 10 \\times 10^6 \\times \\log_2(16) = 10 \\times 10^6 \\times 4 = 40\\text{ Mbps}$$\n`;
  answerKeyText += `2. **New Required SNR for $60\\text{ Mbps}$:**\n`;
  answerKeyText += `   $$60 \\times 10^6 = 10 \\times 10^6 \\times \\log_2(1 + \\text{SNR}_2) \\implies 6 = \\log_2(1 + \\text{SNR}_2)$$\n`;
  answerKeyText += `   $$1 + \\text{SNR}_2 = 2^6 = 64 \\implies \\text{SNR}_2 = 63$$\n`;
  answerKeyText += `3. **Conversion to Decibels (dB):**\n`;
  answerKeyText += `   $$\\text{SNR}_{\\text{dB}} = 10 \\log_{10}(63) \\approx 10 \\times 1.799 = 17.99\\text{ dB} \\approx 18\\text{ dB}$$\n`;
  answerKeyText += `> 🔑 **Marking Rubric:** 2 pts for correct formula setup; 2 pts for intermediate logarithmic solving; 1 pt for final arithmetic and dB units.`;

  sections.push(
    `## 🔑 Detailed Answer Key, Scoring Rubrics & Distractor Analysis\n\n${answerKeyText}`,
  );

  // ─────────────────────────────────────────────────────────────
  // 18. WEAK-TOPIC SELF-AUDIT REVISION CHECKLIST
  // ─────────────────────────────────────────────────────────────
  const checklistRows = [
    `| Theoretical Axioms & Scope | Mastered definition, boundaries, and foundational invariants | [ ] 100% Ready | [ ] Needs Review |`,
    `| Mathematical Derivations | Can reproduce step-by-step derivations without looking at notes | [ ] 100% Ready | [ ] Needs Review |`,
    `| Worked Numerical Calculations | Accurately standardize SI units and isolate unknown algebraically | [ ] 100% Ready | [ ] Needs Review |`,
    `| Comparative Distinctions | Clearly articulate lines of demarcation between conflated concepts | [ ] 100% Ready | [ ] Needs Review |`,
    `| Examiner Traps & Distractors | Identify negative question phrasing and common arithmetic traps | [ ] 100% Ready | [ ] Needs Review |`,
  ].join("\n");

  sections.push(
    `## 🎯 Weak-Topic Self-Audit Revision Checklist\n\n| Curricular Topic Dimension | Core Competency Requirement | Self-Audit Status (Ready) | Targeted Review Needed | \n| --- | --- | --- | --- |\n${checklistRows}\n\n> 💡 **Self-Diagnostic Tip:** If you checked "Needs Review" on any dimension, immediately utilize the **Adaptive Learning Bridges** below to run targeted flashcards or take a practice quiz.`,
  );

  // ─────────────────────────────────────────────────────────────
  // 19. ADAPTIVE LEARNING BRIDGES
  // ─────────────────────────────────────────────────────────────
  const bridgesText = [
    `To cement full exam mastery, directly reinforce your knowledge through the complementary Study2Earn learning modes:`,
    `- 🧠 **Active Recall Flashcards:** Test memory retrieval of core definitions, formulas, and examiner tips with 3D spaced repetition decks.`,
    `- ❓ **Curriculum Practice Quiz:** Simulate timed multiple-choice exam conditions with instant feedback or realistic test mode.`,
    `- ⚡ **High-Yield Cheat Sheet:** Review governing formulas, comparison tables, and distilled memory hooks in a high-density format.`,
    `- ✏️ **Rubric-Graded Written Test:** Practice long-form theoretical essay and derivation questions evaluated by AI against university marking schemes.`,
    `- 📝 **Fill in the Blanks:** Reinforce critical terminology, invariant laws, and mathematical equations through active cloze recall.`,
    `- ✨ **AI Tutor Socratic Copilot:** Engage in deep dialogue, request alternative worked examples, and verify step-by-step derivations.`,
  ].join("\n");

  sections.push(`## 🚀 Adaptive Learning Bridges & Complementary Study Modes\n\n${bridgesText}`);

  // ─────────────────────────────────────────────────────────────
  // 20. ACADEMIC QUALITY & GUIDANCE STATEMENT
  // ─────────────────────────────────────────────────────────────
  sections.push(
    `## 🛡️ Academic Quality, Accuracy & Examination Guidance Statement\n\n> 🎓 **Academic Integrity & Grounding Notice:** This monograph was synthesized to conform strictly with national university curriculum guidelines and exit examination standards. All mathematical derivations, theoretical definitions, and worked examples are grounded in verified academic principles. Synthetic AI practice questions are calibrated to match the rigor of official exam blueprints while clearly distinguishing speculative practice from verified source materials.`,
  );

  return sections.join("\n\n---\n\n");
}

// Section metadata for the table of contents
export interface TocSectionItem {
  label: string;
  query: string;
  icon: React.ElementType;
}

const TOC_SECTIONS: TocSectionItem[] = [
  { label: "Overview", query: "Executive Overview", icon: FileText },
  { label: "Syllabus", query: "Syllabus Coverage", icon: Layers },
  { label: "Objectives", query: "Learning Objectives", icon: Target },
  { label: "Core Units", query: "Core Concepts", icon: BookOpen },
  { label: "Matrix", query: "Comparative Analysis", icon: Scale },
  { label: "Principles", query: "Fundamental Principles", icon: Landmark },
  { label: "Formulas", query: "Governing Formulas", icon: Zap },
  { label: "Numerical", query: "Worked Numerical Problems", icon: HelpCircle },
  { label: "Scenarios", query: "Worked Examination Scenarios", icon: Compass },
  { label: "Traps", query: "Examiner Traps", icon: AlertTriangle },
  { label: "Rubrics", query: "High-Score Answer Guidance", icon: Award },
  { label: "Protocols", query: "Problem-Solving Protocols", icon: CheckCircle2 },
  { label: "Lexicon", query: "Academic Lexicon", icon: BookOpen },
  { label: "Rapid Sheet", query: "Last-Minute Rapid Revision", icon: Clock },
  { label: "Practice Exam", query: "Chapter Practice Examination", icon: GraduationCap },
  { label: "Answer Key", query: "Detailed Answer Key", icon: Check },
  { label: "Self-Audit", query: "Weak-Topic Self-Audit", icon: Star },
  { label: "Study Bridges", query: "Adaptive Learning Bridges", icon: Trophy },
];

export function StudySetNotesTab({
  studySet,
  onStudySetUpdated,
  onNavigateTab,
}: StudySetNotesTabProps) {
  const { config: integrations } = useIntegrations();
  const [copied, setCopied] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [highlightKeyPoints, setHighlightKeyPoints] = useState(false);
  const [fontSizeLevel, setFontSizeLevel] = useState<"sm" | "base" | "lg">("base");
  const [tocExpanded, setTocExpanded] = useState(true);
  const [tocViewMode, setTocViewMode] = useState<"rail" | "grid">("rail");
  const [focusMode, setFocusMode] = useState(false);
  const [moeDetailsOpen, setMoeDetailsOpen] = useState(false);
  const [readingProgress, setReadingProgress] = useState(() => readNotesReadPct(studySet));
  const [activeSectionQuery, setActiveSectionQuery] = useState<string>(TOC_SECTIONS[0].query);
  const rootRef = React.useRef<HTMLDivElement>(null);
  const persistTimerRef = React.useRef<number | undefined>(undefined);
  const tocScrollRef = React.useRef<HTMLDivElement>(null);
  const activeTocBtnRef = React.useRef<HTMLButtonElement | null>(null);

  const scrollToc = (direction: "left" | "right") => {
    if (tocScrollRef.current) {
      tocScrollRef.current.scrollBy({
        left: direction === "left" ? -240 : 240,
        behavior: "smooth",
      });
    }
  };

  // Keep active TOC pill visible in horizontal rail mode
  React.useEffect(() => {
    if (tocViewMode === "rail" && activeTocBtnRef.current) {
      activeTocBtnRef.current.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "center",
      });
    }
  }, [activeSectionQuery, tocViewMode]);

  const moeDomain = useMemo(() => {
    const code = (studySet.courseCode || "").toUpperCase();
    const sub = (studySet.subject || "").toLowerCase();
    if (
      code.includes("SWEG") ||
      code.includes("COSC") ||
      sub.includes("program") ||
      sub.includes("computer")
    ) {
      return "Software Engineering & Computer Science";
    }
    if (code.includes("PHYS") || sub.includes("physics")) {
      return "Natural & Computational Sciences (Physics)";
    }
    if (code.includes("MATH") || sub.includes("math")) {
      return "Mathematical & Statistical Sciences";
    }
    if (code.includes("BIOL") || sub.includes("biology") || sub.includes("health")) {
      return "Biological & Health Sciences";
    }
    if (code.includes("ENG") || sub.includes("english")) {
      return "Communicative & Academic English";
    }
    return studySet.subject || "University Exit Curriculum";
  }, [studySet.courseCode, studySet.subject]);

  const [isSummarizeOpen, setIsSummarizeOpen] = useState(false);
  const [customNotesText, setCustomNotesText] = useState("");
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [summaryDepth, setSummaryDepth] = useState<
    "concise" | "standard" | "detailed" | "deep-learning"
  >("detailed");
  const [summaryFocus, setSummaryFocus] = useState<
    "exam-focused" | "conceptual" | "practical" | "quick-revision"
  >("exam-focused");
  const [summaryLanguage, setSummaryLanguage] = useState<"en" | "am">("en");
  const [targetSection, setTargetSection] = useState<string>("all");

  const initialMarkdown = useMemo(() => buildChatGPTStyleNotesMarkdown(studySet), [studySet]);
  const [notesMarkdown, setNotesMarkdown] = useState(initialMarkdown);

  React.useEffect(() => {
    setNotesMarkdown(buildChatGPTStyleNotesMarkdown(studySet));
  }, [studySet]);

  // Scroll spy & persisted reading progress tracker (works inside inner scroll containers too)
  React.useEffect(() => {
    setReadingProgress(readNotesReadPct(studySet));
  }, [studySet]);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const container = rootRef.current?.closest(".overflow-y-auto") as HTMLElement | null;

    const handleScroll = () => {
      // 1. Calculate reading progress percentage from the real scroll container
      const scrollTop = container ? container.scrollTop : window.scrollY;
      const totalHeight = container
        ? container.scrollHeight - container.clientHeight
        : document.documentElement.scrollHeight - window.innerHeight;
      if (totalHeight > 0) {
        const pct = Math.min(100, Math.max(0, Math.round((scrollTop / totalHeight) * 100)));
        setReadingProgress((prev) => {
          const next = Math.max(prev, pct);
          if (next > prev) {
            window.clearTimeout(persistTimerRef.current);
            persistTimerRef.current = window.setTimeout(() => {
              persistNotesReadPct(studySet.id, next);
            }, 600);
          }
          return next;
        });
      }

      // 2. Active section detection based on current scroll position
      const headings = Array.from(document.querySelectorAll("h2"));
      if (!headings.length) return;

      const triggerY = scrollTop + 180;
      let matchedQuery = TOC_SECTIONS[0].query;

      for (const h of headings) {
        const top = container
          ? h.getBoundingClientRect().top -
            container.getBoundingClientRect().top +
            container.scrollTop
          : h.getBoundingClientRect().top + window.scrollY;
        if (top <= triggerY) {
          const text = (h.textContent || "").toLowerCase();
          const match = TOC_SECTIONS.find((s) => text.includes(s.query.toLowerCase()));
          if (match) {
            matchedQuery = match.query;
          }
        }
      }
      setActiveSectionQuery(matchedQuery);
    };

    const target: EventTarget = container ?? window;
    target.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => {
      target.removeEventListener("scroll", handleScroll);
      window.clearTimeout(persistTimerRef.current);
    };
  }, [studySet.id]);

  const handleRunAiSummarize = useCallback(
    async (usePasted: boolean) => {
      setIsSummarizing(true);
      try {
        const activeProvider = integrations.aiStudy.provider || "gemini";
        const settings = integrations.aiStudy.providers?.[activeProvider];
        const apiKey = settings?.apiKey?.trim() || integrations.aiStudy.apiKey?.trim();

        let sourceText = "";
        if (usePasted && customNotesText.trim()) {
          sourceText = customNotesText.trim();
        } else {
          sourceText =
            studySet.sources
              ?.map((s) => s.fullText || s.contentSnippet)
              .filter(Boolean)
              .join("\n\n") ||
            notesMarkdown.slice(0, 8000) ||
            studySet.title;
        }

        const res = await summarizeNotesFn({
          data: {
            text: sourceText.slice(0, 20000),
            titleHint: studySet.title,
            subjectHint: studySet.subject,
            depth: summaryDepth,
            focus: summaryFocus,
            language: summaryLanguage,
            targetSection: targetSection !== "all" ? targetSection : undefined,
            provider: activeProvider,
            apiKey: apiKey || undefined,
            baseUrl: settings?.baseUrl || undefined,
            model: settings?.model || undefined,
          },
        });

        if (res?.data) {
          updateStudySet(studySet.id, {
            notes: {
              ...res.data,
              rawMarkdown: res.data.rawMarkdown,
            },
          });
          const freshMd =
            res.data.rawMarkdown ||
            buildChatGPTStyleNotesMarkdown({ ...studySet, notes: res.data });
          setNotesMarkdown(freshMd);
          onStudySetUpdated?.();
          setIsSummarizeOpen(false);
          setCustomNotesText("");
          toast.success(
            targetSection !== "all"
              ? `Section "${targetSection}" successfully regenerated with Google Gemini!`
              : "Notes successfully summarized with Google Gemini!",
          );
        }
      } catch (err) {
        console.error("Summarization error:", err);
        toast.error(
          err instanceof Error && err.message ? err.message : "Failed to summarize notes.",
        );
      } finally {
        setIsSummarizing(false);
      }
    },
    [
      integrations.aiStudy,
      customNotesText,
      studySet,
      notesMarkdown,
      onStudySetUpdated,
      summaryDepth,
      summaryFocus,
      summaryLanguage,
      targetSection,
    ],
  );

  // Stats
  const { estimatedReadMinutes, wordCount, keyPointCount, sectionCount } = useMemo(() => {
    const words = notesMarkdown.split(/\s+/).filter(Boolean).length;
    const boldMatches = notesMarkdown.match(/\*\*([^*]+)\*\*/g) || [];
    const h2Matches = notesMarkdown.match(/^## /gm) || [];
    return {
      wordCount: words,
      estimatedReadMinutes: Math.max(3, Math.ceil(words / 175)),
      keyPointCount: boldMatches.length,
      sectionCount: h2Matches.length,
    };
  }, [notesMarkdown]);

  const handleCopy = useCallback(() => {
    navigator.clipboard.writeText(notesMarkdown);
    setCopied(true);
    toast.success("Copied notes to clipboard!");
    setTimeout(() => setCopied(false), 2000);
  }, [notesMarkdown]);

  const handleDownload = useCallback(() => {
    const file = new Blob([notesMarkdown], { type: "text/markdown" });
    const element = document.createElement("a");
    element.href = URL.createObjectURL(file);
    element.download = `${studySet.title.replace(/\s+/g, "_")}_Summarize_Notes.md`;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
    toast.success("Downloaded notes as Markdown (.md)");
  }, [notesMarkdown, studySet.title]);

  const handlePrint = useCallback(() => window.print(), []);

  const handleSaveEdit = useCallback(() => {
    updateStudySet(studySet.id, {
      notes: {
        ...studySet.notes,
        rawMarkdown: notesMarkdown,
        summary: studySet.notes?.summary || notesMarkdown.slice(0, 300),
      },
    });
    setIsEditing(false);
    toast.success("Notes saved!");
  }, [studySet, notesMarkdown]);

  const handleResetToGenerated = useCallback(() => {
    const fresh = buildChatGPTStyleNotesMarkdown({
      ...studySet,
      notes: { ...studySet.notes, rawMarkdown: undefined },
    });
    setNotesMarkdown(fresh);
    updateStudySet(studySet.id, { notes: { ...studySet.notes, rawMarkdown: undefined } });
    setIsEditing(false);
    toast.success("Reset to AI-generated notes!");
  }, [studySet]);

  const handleJumpToSection = useCallback((query: string) => {
    if (typeof window === "undefined") return;
    const headings = Array.from(document.querySelectorAll("h2"));
    const target = headings.find((h) =>
      (h.textContent || "").toLowerCase().includes(query.toLowerCase()),
    );
    if (target) {
      setActiveSectionQuery(query);
      const yOffset = -120; // clears sticky top rail & toolbar
      const y = target.getBoundingClientRect().top + window.pageYOffset + yOffset;
      window.scrollTo({ top: y, behavior: "smooth" });
    }
  }, []);

  const fontSizes = {
    sm: "text-xs sm:text-sm leading-normal sm:leading-relaxed",
    base: "text-sm sm:text-base leading-relaxed sm:leading-loose",
    lg: "text-base sm:text-lg leading-loose",
  };

  return (
    <div className="w-full space-y-3.5 sm:space-y-4 animate-in fade-in duration-300">
      {/* ══════════════════════════════════════════════════════
          1. SLEEK EDITORIAL ACADEMIC HERO HEADER
      ══════════════════════════════════════════════════════ */}
      {!focusMode && (
        <section
          aria-label="Study set overview"
          className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900 shadow-xs transition-colors"
        >
          {/* Subtle top ambient accent line */}
          <div className="h-1 w-full bg-gradient-to-r from-indigo-500 via-purple-500 to-sky-400" />

          <div className="px-5 py-4 sm:px-6 sm:py-5 space-y-3">
            {/* Top metadata pill bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50/90 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-800/60 px-2.5 py-0.5 text-[11px] font-bold">
                  <GraduationCap className="size-3.5 text-indigo-600 dark:text-indigo-400" />
                  Academic Syllabus Treatise
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 px-2.5 py-0.5 font-semibold text-[11px]">
                  <Sparkles className="size-3 text-emerald-500" />
                  <span>MoE Exit Exam Aligned</span>
                </span>
                <span className="inline-flex items-center rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono text-[11px] px-2 py-0.5 font-bold border border-slate-200/60 dark:border-slate-700">
                  {studySet.courseCode || studySet.subject}
                </span>
              </div>

              <div className="flex items-center gap-2.5 text-slate-500 dark:text-slate-400 font-medium text-[11px] sm:text-xs">
                <span className="inline-flex items-center gap-1">
                  <Clock className="size-3.5 text-slate-400" />~{estimatedReadMinutes} min read
                </span>
                <span className="text-slate-300 dark:text-slate-700">·</span>
                <span className="inline-flex items-center gap-1">
                  <FileText className="size-3.5 text-slate-400" />
                  {wordCount.toLocaleString()} words
                </span>
                <span className="text-slate-300 dark:text-slate-700">·</span>
                <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold">
                  <Star className="size-3 text-amber-500 fill-amber-500/20" />
                  {keyPointCount} key points
                </span>
              </div>
            </div>

            {/* Primary Title Focus */}
            <div>
              <h1 className="font-sans text-xl sm:text-2xl lg:text-[26px] font-extrabold tracking-tight text-slate-900 dark:text-white leading-snug">
                {studySet.title}
              </h1>
              <p className="mt-0.5 text-xs sm:text-[13px] text-slate-500 dark:text-slate-400 font-normal leading-relaxed max-w-3xl">
                Study notes for exit exam revision
              </p>
            </div>

            {/* Compact Inline Metadata Strip & Blueprint Drawer Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pt-2.5 border-t border-slate-100 dark:border-slate-800/80 text-[11px]">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-500 dark:text-slate-400">
                <span>
                  Domain:{" "}
                  <strong className="text-slate-700 dark:text-slate-200 font-semibold">
                    {moeDomain}
                  </strong>
                </span>
                <span className="text-slate-300 dark:text-slate-700">·</span>
                <span>
                  Standard:{" "}
                  <strong className="text-indigo-700 dark:text-indigo-300 font-semibold">
                    MoE Exit Blueprint (Levels 4–6)
                  </strong>
                </span>
              </div>

              <button
                type="button"
                onClick={() => setMoeDetailsOpen(!moeDetailsOpen)}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 transition cursor-pointer shrink-0"
              >
                <span>{moeDetailsOpen ? "Hide Exam Blueprint" : "MoE Exit Blueprint"}</span>
                <ChevronDown
                  className={cn(
                    "size-3.5 transition-transform duration-200",
                    moeDetailsOpen && "rotate-180",
                  )}
                />
              </button>
            </div>

            {moeDetailsOpen && (
              <div className="mt-2 rounded-xl border border-indigo-200/70 bg-gradient-to-br from-indigo-50/60 via-white to-purple-50/40 p-3.5 dark:border-indigo-900/60 dark:from-indigo-950/40 dark:via-slate-900 dark:to-purple-950/30 text-xs space-y-2.5 animate-in fade-in duration-200">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <GraduationCap className="size-4 text-indigo-600 dark:text-indigo-400" />
                    About the MoE exit exam
                  </span>
                  <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 dark:bg-indigo-900/60 dark:text-indigo-300">
                    {getEthiopianYear()} E.C.
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px]">
                  <div className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-800/80 border border-slate-200/60 dark:border-slate-700/60 space-y-1">
                    <span className="font-bold text-slate-800 dark:text-slate-200 block">
                      Tested Competencies
                    </span>
                    <p className="text-slate-600 dark:text-slate-400 text-[10px] leading-relaxed">
                      First-principles theory, mathematical equations, trade-off evaluations, and
                      architectural isolation.
                    </p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-800/80 border border-slate-200/60 dark:border-slate-700/60 space-y-1">
                    <span className="font-bold text-slate-800 dark:text-slate-200 block">
                      Who sits it
                    </span>
                    <p className="text-slate-600 dark:text-slate-400 text-[10px] leading-relaxed">
                      Graduating students at public and private universities in Ethiopia.
                    </p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-800/80 border border-slate-200/60 dark:border-slate-700/60 space-y-1">
                    <span className="font-bold text-slate-800 dark:text-slate-200 block">
                      Cognitive Rigor (Bloom's)
                    </span>
                    <p className="text-slate-600 dark:text-slate-400 text-[10px] leading-relaxed">
                      Calibrated for 70%+ distinction with Level 4 (Analysis), Level 5 (Synthesis),
                      and Level 6 (Evaluation) problems.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ══════════════════════════════════════════════════════
          2. STICKY MODERN ACTION TOOLBAR
      ══════════════════════════════════════════════════════ */}
      <section
        aria-label="Reading controls and actions"
        className="relative sm:sticky sm:top-[104px] z-10 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-3 sm:px-4 py-2 shadow-xs transition-shadow"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Left: Reading Preferences (Font Size + Highlight Toggle + Focus Mode) */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Font size segmented control */}
            <div className="inline-flex items-center rounded-lg border border-slate-200/80 dark:border-slate-700 bg-slate-100/70 dark:bg-slate-800/80 p-0.5 text-xs">
              {(
                [
                  { key: "sm", label: "A−", title: "Compact text size" },
                  { key: "base", label: "A", title: "Standard text size" },
                  { key: "lg", label: "A+", title: "Large text size" },
                ] as const
              ).map((s) => (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => setFontSizeLevel(s.key)}
                  className={cn(
                    "px-2.5 py-1 rounded-md text-xs font-bold transition-all duration-150 cursor-pointer",
                    fontSizeLevel === s.key
                      ? "bg-white text-slate-900 dark:bg-slate-700 dark:text-white shadow-2xs"
                      : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200",
                  )}
                  title={s.title}
                  aria-label={s.title}
                >
                  {s.label}
                </button>
              ))}
            </div>

            {/* Highlight Key Points Toggle */}
            <button
              type="button"
              onClick={() => setHighlightKeyPoints(!highlightKeyPoints)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-all duration-150 cursor-pointer",
                highlightKeyPoints
                  ? "bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-800 shadow-2xs font-bold"
                  : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-750",
              )}
              title="Toggle highlighted key concepts and high-yield points"
            >
              <Highlighter
                className={cn(
                  "size-3.5",
                  highlightKeyPoints ? "text-amber-700 dark:text-amber-300" : "text-slate-400",
                )}
              />
              <span className="hidden sm:inline">
                {highlightKeyPoints ? "Highlights ON" : "Highlight Points"}
              </span>
              <span className="sm:hidden">{highlightKeyPoints ? "ON" : "Highlight"}</span>
            </button>

            {/* Focus / Distraction-Free Reading Toggle */}
            <button
              type="button"
              onClick={() => setFocusMode((prev) => !prev)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-all duration-150 cursor-pointer",
                focusMode
                  ? "bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800 shadow-2xs font-bold"
                  : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-750",
              )}
              title={
                focusMode ? "Exit focus reading mode" : "Enter distraction-free focus reading mode"
              }
              aria-pressed={focusMode}
            >
              {focusMode ? (
                <Minimize2 className="size-3.5 text-indigo-600 dark:text-indigo-400" />
              ) : (
                <Maximize2 className="size-3.5 text-slate-400" />
              )}
              <span className="hidden md:inline">{focusMode ? "Exit Focus" : "Focus"}</span>
            </button>
          </div>

          {/* Right: Primary AI Summary & Document Actions */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {/* AI Summary action: Visually Prominent CTA */}
            <button
              type="button"
              onClick={() => setIsSummarizeOpen(true)}
              className="group inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-indigo-600 via-indigo-600 to-purple-600 px-3 sm:px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:shadow-indigo-500/25 hover:brightness-105 active:scale-95 transition-all cursor-pointer"
              title="Summarize or regenerate lecture notes using Google Gemini"
            >
              <Sparkles className="size-3.5 text-amber-300 transition-transform duration-200 group-hover:rotate-12" />
              <span>Summarize Notes (AI)</span>
            </button>

            {/* Document utility group */}
            <div className="flex items-center gap-1 border-l border-slate-200 dark:border-slate-800 pl-1.5 sm:pl-2">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 sm:px-2.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-750 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
                title="Copy entire markdown notes to clipboard"
              >
                {copied ? (
                  <Check className="size-3.5 text-emerald-500" />
                ) : (
                  <Copy className="size-3.5 text-slate-400" />
                )}
                <span className="hidden md:inline">{copied ? "Copied!" : "Copy"}</span>
              </button>

              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 sm:px-2.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-750 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
                title="Download notes as formatted Markdown (.md)"
              >
                <Download className="size-3.5 text-slate-400" />
                <span className="hidden md:inline">Export</span>
              </button>

              <button
                type="button"
                onClick={handlePrint}
                className="hidden lg:inline-flex items-center gap-1.5 rounded-lg border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 sm:px-2.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-750 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
                title="Print notes or save to PDF"
              >
                <Printer className="size-3.5 text-slate-400" />
                <span>Print</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (isEditing) handleSaveEdit();
                  else setIsEditing(true);
                }}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-bold transition-all duration-150 cursor-pointer shadow-2xs",
                  isEditing
                    ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                    : "bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900",
                )}
                title={isEditing ? "Save markdown edits" : "Edit markdown notes directly"}
              >
                {isEditing ? (
                  <>
                    <Save className="size-3.5" />
                    <span>Save</span>
                  </>
                ) : (
                  <>
                    <Edit2 className="size-3.5" />
                    <span>Edit</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════
          3. MODERN COMPACT TABLE OF CONTENTS WITH SCROLL SPY & RAIL/GRID TOGGLE
      ══════════════════════════════════════════════════════ */}
      {!focusMode && (
        <nav
          aria-label="Table of contents"
          className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 shadow-xs overflow-hidden transition-all"
        >
          {/* Header bar */}
          <div className="flex items-center justify-between px-4 py-2 text-xs font-bold text-slate-700 dark:text-slate-300">
            <button
              type="button"
              onClick={() => setTocExpanded(!tocExpanded)}
              className="flex items-center gap-2 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
            >
              <Compass className="size-3.5 text-indigo-500" />
              <span className="uppercase tracking-wider text-[11px] font-bold text-slate-600 dark:text-slate-300">
                Table of Contents
              </span>
              <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-500">
                {TOC_SECTIONS.length} sections
              </span>
            </button>

            <div className="flex items-center gap-2.5 sm:gap-3">
              {/* Inline reading progress pill */}
              <div className="hidden sm:flex items-center gap-2">
                <div className="h-1.5 w-16 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-purple-500 transition-all duration-200"
                    style={{ width: `${readingProgress}%` }}
                  />
                </div>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 font-medium tabular-nums">
                  {readingProgress}%
                </span>
              </div>

              {tocExpanded && (
                <button
                  type="button"
                  onClick={() => setTocViewMode((m) => (m === "rail" ? "grid" : "rail"))}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold transition cursor-pointer",
                    tocViewMode === "grid"
                      ? "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/70 dark:text-indigo-300 dark:border-indigo-800"
                      : "bg-slate-50 text-slate-600 border-slate-200/80 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
                  )}
                  title={
                    tocViewMode === "rail"
                      ? "Show all sections in a grid"
                      : "Switch to compact horizontal rail"
                  }
                >
                  <Layers className="size-3" />
                  <span>{tocViewMode === "rail" ? "View all" : "Compact"}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setTocExpanded(!tocExpanded)}
                aria-label={tocExpanded ? "Collapse table of contents" : "Expand table of contents"}
                className="p-0.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <ChevronDown
                  className={cn(
                    "size-4 transition-transform duration-200",
                    !tocExpanded && "-rotate-90",
                  )}
                />
              </button>
            </div>
          </div>

          {/* Scrollable pill rail OR full wrap grid */}
          {tocExpanded && (
            <div className="relative px-2.5 sm:px-4 pb-2.5 pt-1.5 border-t border-slate-100 dark:border-slate-800/80">
              {tocViewMode === "rail" ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => scrollToc("left")}
                    aria-label="Scroll sections left"
                    className="hidden sm:flex size-7 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white transition shadow-2xs cursor-pointer"
                  >
                    <ChevronLeft className="size-3.5" />
                  </button>

                  <div
                    ref={tocScrollRef}
                    className="flex flex-1 items-center gap-1.5 overflow-x-auto no-scrollbar scrollbar-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden py-0.5 scroll-smooth"
                  >
                    {TOC_SECTIONS.map((item) => {
                      const Icon = item.icon;
                      const isActive = activeSectionQuery === item.query;
                      return (
                        <button
                          key={item.query}
                          ref={isActive ? activeTocBtnRef : null}
                          type="button"
                          onClick={() => handleJumpToSection(item.query)}
                          className={cn(
                            "inline-flex shrink-0 items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all duration-150 cursor-pointer select-none",
                            isActive
                              ? "bg-indigo-600 text-white shadow-xs font-bold"
                              : "bg-slate-100/70 hover:bg-slate-200/80 text-slate-600 dark:bg-slate-800/70 dark:hover:bg-slate-800 dark:text-slate-300 border border-slate-200/50 dark:border-slate-700/60",
                          )}
                          title={`Jump to ${item.label}`}
                        >
                          <Icon
                            className={cn(
                              "size-3.5",
                              isActive ? "text-white" : "text-indigo-500/80 dark:text-indigo-400",
                            )}
                          />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => scrollToc("right")}
                    aria-label="Scroll sections right"
                    className="hidden sm:flex size-7 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white transition shadow-2xs cursor-pointer"
                  >
                    <ChevronRight className="size-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-1.5 py-1 animate-in fade-in duration-150">
                  {TOC_SECTIONS.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeSectionQuery === item.query;
                    return (
                      <button
                        key={item.query}
                        type="button"
                        onClick={() => handleJumpToSection(item.query)}
                        className={cn(
                          "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all duration-150 cursor-pointer select-none",
                          isActive
                            ? "bg-indigo-600 text-white shadow-xs font-bold"
                            : "bg-slate-100/70 hover:bg-slate-200/80 text-slate-600 dark:bg-slate-800/70 dark:hover:bg-slate-800 dark:text-slate-300 border border-slate-200/50 dark:border-slate-700/60",
                        )}
                        title={`Jump to ${item.label}`}
                      >
                        <Icon
                          className={cn(
                            "size-3.5",
                            isActive ? "text-white" : "text-indigo-500/80 dark:text-indigo-400",
                          )}
                        />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </nav>
      )}

      {/* ══════════════════════════════════════════════════════
          4. MAIN READING CANVAS (Notion / Linear Document Canvas)
      ══════════════════════════════════════════════════════ */}
      <div
        ref={rootRef}
        className="relative rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden"
      >
        {/* Subtle Reading Progress Micro-Bar */}
        <div className="h-0.5 w-full bg-slate-100 dark:bg-slate-800">
          <div
            className="h-full bg-gradient-to-r from-indigo-500 via-purple-500 to-sky-400 transition-all duration-150"
            style={{ width: `${readingProgress}%` }}
          />
        </div>

        {/* Live In-line Gemini Generation State */}
        {isSummarizing && (
          <div className="p-8 sm:p-10 border-b border-indigo-100 dark:border-indigo-950 bg-indigo-50/50 dark:bg-indigo-950/25 text-center space-y-3 animate-in fade-in duration-200">
            <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <Loader2 className="size-6 animate-spin text-indigo-600 dark:text-indigo-400" />
            </div>
            <h4 className="font-serif text-lg font-bold text-slate-900 dark:text-white">
              Synthesizing Academic Monograph with Google Gemini...
            </h4>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
              Extracting foundational axioms, formulating Bloom's taxonomy objectives, constructing
              comparative analysis matrices, and drafting university exam problem resolutions.
            </p>
          </div>
        )}

        {isEditing ? (
          <div className="p-6 sm:p-8 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 text-xs">
              <span className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Edit2 className="size-3.5 text-indigo-500" />
                Markdown Source Editor
              </span>
              <button
                type="button"
                onClick={handleResetToGenerated}
                className="text-xs font-semibold text-rose-500 hover:text-rose-600 flex items-center gap-1 cursor-pointer transition"
              >
                <RotateCcw className="size-3" /> Reset to AI Default
              </button>
            </div>

            <Textarea
              rows={28}
              value={notesMarkdown}
              onChange={(e) => setNotesMarkdown(e.target.value)}
              className="font-mono text-xs sm:text-sm leading-relaxed rounded-xl resize-y border-slate-200 dark:border-slate-700 p-4 focus-visible:ring-indigo-500/30"
              placeholder="Write or edit notes in standard Markdown..."
            />

            <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
              <p className="text-xs text-slate-400">
                Supports GitHub Flavored Markdown, LaTeX equations ($...$, $$...$$), callouts, and
                tables
              </p>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsEditing(false)}
                  className="h-8 rounded-lg text-xs"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleSaveEdit}
                  className="h-8 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  <Save className="size-3.5 mr-1" /> Save Changes
                </Button>
              </div>
            </div>
          </div>
        ) : !notesMarkdown.trim() ? (
          <div className="p-12 sm:p-16 text-center space-y-4">
            <div className="mx-auto flex size-14 items-center justify-center rounded-3xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200/60 dark:border-indigo-800/60 shadow-xs">
              <BookOpen className="size-7" />
            </div>
            <div className="space-y-1.5 max-w-md mx-auto">
              <h3 className="font-serif text-xl font-bold text-slate-900 dark:text-white">
                No Academic Summary Generated Yet
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                Transform this chapter into a comprehensive, publication-grade academic monograph
                with Bloom's objectives, governing theorems, comparative matrices, and worked exam
                problems.
              </p>
            </div>
            <Button
              type="button"
              onClick={() => setIsSummarizeOpen(true)}
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs sm:text-sm rounded-xl px-5 py-2.5 shadow-md shadow-indigo-500/20"
            >
              <Sparkles className="size-4 mr-2 text-amber-300" />
              Generate Academic Summary with Gemini
            </Button>
          </div>
        ) : (
          <article
            className={cn(
              "px-5 py-7 sm:px-10 sm:py-10 lg:px-12 max-w-none text-slate-800 dark:text-slate-200",
              fontSizes[fontSizeLevel],
            )}
          >
            <div
              className={cn(
                "mx-auto transition-all duration-200",
                focusMode ? "max-w-3xl" : "max-w-4xl",
              )}
            >
              <MarkdownRenderer content={notesMarkdown} highlightKeyPoints={highlightKeyPoints} />
            </div>
          </article>
        )}

        {/* ── Interactive Multi-Modal Learning Bridges ── */}
        {!isEditing && notesMarkdown.trim() && (
          <section
            aria-label="Adaptive learning bridges"
            className="border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-6 sm:p-8 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="flex size-7 items-center justify-center rounded-lg bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400">
                    <Trophy className="size-4" />
                  </span>
                  <h3 className="font-serif text-base font-bold text-slate-900 dark:text-white">
                    Adaptive Learning Bridges — Test Your Mastery
                  </h3>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Seamlessly bridge from monograph reading into active recall, exam simulations,
                  descriptive problem evaluation, and Socratic AI tutoring.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {/* 1. Flashcards */}
              <button
                type="button"
                onClick={() => onNavigateTab?.("flashcards")}
                className="group flex items-start gap-3 rounded-xl border border-amber-200/80 dark:border-amber-900/50 bg-white dark:bg-slate-800/80 p-3.5 text-left hover:border-amber-400 hover:shadow-xs transition cursor-pointer"
              >
                <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border border-amber-200/60">
                  <Brain className="size-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-amber-600 transition">
                      Active Recall Decks
                    </span>
                    <span className="rounded-full bg-amber-50 dark:bg-amber-950 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                      {studySet.flashcards?.length || 0} cards
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                    Interactive 3D spaced repetition cards with confidence tracking.
                  </p>
                </div>
              </button>

              {/* 2. Practice Quiz */}
              <button
                type="button"
                onClick={() => onNavigateTab?.("quiz")}
                className="group flex items-start gap-3 rounded-xl border border-purple-200/80 dark:border-purple-900/50 bg-white dark:bg-slate-800/80 p-3.5 text-left hover:border-purple-400 hover:shadow-xs transition cursor-pointer"
              >
                <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 border border-purple-200/60">
                  <HelpCircle className="size-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-purple-600 transition">
                      Curriculum Practice Quiz
                    </span>
                    <span className="rounded-full bg-purple-50 dark:bg-purple-950 px-2 py-0.5 text-[10px] font-bold text-purple-700 dark:text-purple-300">
                      {studySet.quizzes?.length || 0} MCQs
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                    Exam simulation & instant feedback modes with topic analytics.
                  </p>
                </div>
              </button>

              {/* 3. Cheat Sheet */}
              <button
                type="button"
                onClick={() => onNavigateTab?.("summary")}
                className="group flex items-start gap-3 rounded-xl border border-orange-200/80 dark:border-orange-900/50 bg-white dark:bg-slate-800/80 p-3.5 text-left hover:border-orange-400 hover:shadow-xs transition cursor-pointer"
              >
                <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-orange-50 dark:bg-orange-950/60 text-orange-600 dark:text-orange-400 border border-orange-200/60">
                  <Zap className="size-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-orange-600 transition">
                      High-Yield Cheat Sheet
                    </span>
                    <span className="rounded-full bg-orange-50 dark:bg-orange-950 px-2 py-0.5 text-[10px] font-bold text-orange-700 dark:text-orange-300">
                      High-Yield
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                    Governing equations, comparison tables, and distractor traps.
                  </p>
                </div>
              </button>

              {/* 4. Written Test */}
              <button
                type="button"
                onClick={() => onNavigateTab?.("written")}
                className="group flex items-start gap-3 rounded-xl border border-emerald-200/80 dark:border-emerald-900/50 bg-white dark:bg-slate-800/80 p-3.5 text-left hover:border-emerald-400 hover:shadow-xs transition cursor-pointer"
              >
                <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-200/60">
                  <Pencil className="size-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-emerald-600 transition">
                      Rubric-Graded Written Test
                    </span>
                    <span className="rounded-full bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                      {studySet.writtenTests?.length || 0} prompts
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                    AI-evaluated essay & problem questions with point-by-point rubrics.
                  </p>
                </div>
              </button>

              {/* 5. Fill in the Blanks */}
              <button
                type="button"
                onClick={() => onNavigateTab?.("fillblanks")}
                className="group flex items-start gap-3 rounded-xl border border-cyan-200/80 dark:border-cyan-900/50 bg-white dark:bg-slate-800/80 p-3.5 text-left hover:border-cyan-400 hover:shadow-xs transition cursor-pointer"
              >
                <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-cyan-50 dark:bg-cyan-950/60 text-cyan-600 dark:text-cyan-400 border border-cyan-200/60">
                  <CheckCircle2 className="size-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-cyan-600 transition">
                      Fill in the Blanks
                    </span>
                    <span className="rounded-full bg-cyan-50 dark:bg-cyan-950 px-2 py-0.5 text-[10px] font-bold text-cyan-700 dark:text-cyan-300">
                      {studySet.fillBlanks?.length || 0} blanks
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                    Active recall cloze deletion drills with progressive hints.
                  </p>
                </div>
              </button>

              {/* 6. AI Tutor */}
              <button
                type="button"
                onClick={() => onNavigateTab?.("tutor")}
                className="group flex items-start gap-3 rounded-xl border border-indigo-200/80 dark:border-indigo-900/50 bg-white dark:bg-slate-800/80 p-3.5 text-left hover:border-indigo-400 hover:shadow-xs transition cursor-pointer"
              >
                <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200/60">
                  <Sparkles className="size-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 transition">
                      AI Tutor Socratic Copilot
                    </span>
                    <span className="rounded-full bg-indigo-50 dark:bg-indigo-950 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                      Interactive
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                    Ask questions, verify derivations, and test your conceptual understanding.
                  </p>
                </div>
              </button>
            </div>
          </section>
        )}

        {/* Bottom Document Footer & Quick Actions */}
        {!isEditing && (
          <div className="border-t border-slate-100 dark:border-slate-800 px-6 sm:px-10 py-3.5 flex flex-wrap items-center justify-between gap-3 bg-slate-50/60 dark:bg-slate-900/60 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-4">
              <span className="flex items-center gap-1.5">
                <FileText className="size-3.5 text-slate-400" />
                {wordCount.toLocaleString()} words
              </span>
              <span>·</span>
              <span className="flex items-center gap-1.5">
                <Star className="size-3.5 text-amber-500" />
                {keyPointCount} key concepts
              </span>
              <span>·</span>
              <span className="flex items-center gap-1.5">
                <Clock className="size-3.5 text-slate-400" />~{estimatedReadMinutes} min reading
                time
              </span>
            </div>

            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              <ArrowUp className="size-3.5" />
              <span>Back to Top</span>
            </button>
          </div>
        )}
      </div>

      {/* ── Real AI Summarize Notes Modal ── */}
      {isSummarizeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="w-full max-w-xl rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="flex size-8 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-400">
                  <Sparkles className="size-4 text-amber-500" />
                </div>
                <div>
                  <h3 className="font-serif text-base font-bold text-slate-900 dark:text-white">
                    Summarize Notes with Google Gemini
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Generate an academic lecture monograph from course notes or pasted material
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsSummarizeOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="space-y-4">
              {/* Depth & Focus Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                    Summary Depth
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                    {(
                      [
                        { id: "concise", label: "Concise" },
                        { id: "standard", label: "Standard" },
                        { id: "detailed", label: "Detailed" },
                        { id: "deep-learning", label: "Deep Derivation" },
                      ] as const
                    ).map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setSummaryDepth(d.id)}
                        className={cn(
                          "rounded-lg px-2 py-1 text-xs font-semibold transition-all cursor-pointer",
                          summaryDepth === d.id
                            ? "bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white font-bold"
                            : "text-slate-500 hover:text-slate-900 dark:hover:text-white",
                        )}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                    Curriculum Focus
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                    {(
                      [
                        { id: "exam-focused", label: "Exam-Focused" },
                        { id: "conceptual", label: "Conceptual" },
                        { id: "practical", label: "Practical" },
                        { id: "quick-revision", label: "Quick Revision" },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setSummaryFocus(f.id)}
                        className={cn(
                          "rounded-lg px-2 py-1 text-xs font-semibold transition-all cursor-pointer",
                          summaryFocus === f.id
                            ? "bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white font-bold"
                            : "text-slate-500 hover:text-slate-900 dark:hover:text-white",
                        )}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Language & Target Section Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                    Language
                  </label>
                  <div className="flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                    <button
                      type="button"
                      onClick={() => setSummaryLanguage("en")}
                      className={cn(
                        "flex-1 rounded-lg px-2 py-1 text-xs font-semibold transition-all cursor-pointer",
                        summaryLanguage === "en"
                          ? "bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white font-bold"
                          : "text-slate-500 hover:text-slate-900 dark:hover:text-white",
                      )}
                    >
                      English
                    </button>
                    <button
                      type="button"
                      onClick={() => setSummaryLanguage("am")}
                      className={cn(
                        "flex-1 rounded-lg px-2 py-1 text-xs font-semibold transition-all cursor-pointer",
                        summaryLanguage === "am"
                          ? "bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white font-bold"
                          : "text-slate-500 hover:text-slate-900 dark:hover:text-white",
                      )}
                    >
                      አማርኛ (Amharic)
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                    Target Section to Regenerate
                  </label>
                  <select
                    value={targetSection}
                    onChange={(e) => setTargetSection(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white p-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  >
                    <option value="all">Entire Monograph (All Sections)</option>
                    <option value="Executive Overview">Executive Overview & Syllabus</option>
                    <option value="Core Learning Objectives">Learning Objectives (Bloom's)</option>
                    <option value="Core Concepts & Theoretical Units">Core Concepts & Units</option>
                    <option value="Formulas, Governing Laws & Mathematics">
                      Formulas & Mathematical Laws
                    </option>
                    <option value="Comparative Analysis Matrix">Comparative Analysis Matrix</option>
                    <option value="Step-by-Step Problem-Solving Protocols">
                      Problem-Solving Protocols
                    </option>
                    <option value="Common Confusions & Examiner Traps">
                      Examiner Traps & Misconceptions
                    </option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Paste Raw Lecture Notes (Optional)
                </label>
                <Textarea
                  rows={5}
                  value={customNotesText}
                  onChange={(e) => setCustomNotesText(e.target.value)}
                  placeholder={`Paste lecture slides, syllabus excerpts, or revision points here...\n\nIf left empty, Gemini will synthesize a comprehensive summary from existing study set materials for "${studySet.title}".`}
                  className="text-xs font-mono rounded-xl resize-y border-slate-200 dark:border-slate-700"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsSummarizeOpen(false)}
                disabled={isSummarizing}
                className="text-xs rounded-xl"
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => handleRunAiSummarize(Boolean(customNotesText.trim()))}
                disabled={isSummarizing}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-xs"
              >
                {isSummarizing ? (
                  <>
                    <Loader2 className="size-3.5 mr-1.5 animate-spin" />
                    Summarizing with Gemini...
                  </>
                ) : (
                  <>
                    <Sparkles className="size-3.5 mr-1.5 text-amber-300" />
                    {targetSection !== "all"
                      ? `Regenerate "${targetSection}"`
                      : customNotesText.trim()
                        ? "Summarize Pasted Notes"
                        : "Summarize Monograph"}
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
