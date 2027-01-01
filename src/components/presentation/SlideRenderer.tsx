import type { SlideMeta } from "@/presentation/data/slides";
import {
  CoverSlide,
  PlatformOverviewSlide,
  ProblemSlide,
  SolutionSlide,
  StudentExperienceSlide,
  VisionSlide,
} from "@/presentation/slides/OpeningSlides";
import {
  AIStudySlide,
  ExaminationSlide,
  LearningMaterialsSlide,
  QuestionBankSlide,
} from "@/presentation/slides/ProductSlides";
import {
  AdminDashboardSlide,
  GamificationSlide,
  PaymentsSlide,
  RewardsSlide,
} from "@/presentation/slides/EconomyAndAdminSlides";
import {
  AIFlowSlide,
  ArchitectureSlide,
  InfrastructureSlide,
  SecuritySlide,
  TechnologySlide,
} from "@/presentation/slides/EngineeringSlides";
import {
  BusinessModelSlide,
  ChallengesSlide,
  ClosingSlide,
  FutureVisionSlide,
  MarketAudienceSlide,
  RoadmapSlide,
} from "@/presentation/slides/StrategyAndClosingSlides";

export function SlideRenderer({ meta }: { meta: SlideMeta }) {
  switch (meta.slug) {
    case "cover":
      return <CoverSlide meta={meta} />;
    case "vision":
      return <VisionSlide meta={meta} />;
    case "problem":
      return <ProblemSlide meta={meta} />;
    case "solution":
      return <SolutionSlide meta={meta} />;
    case "platform-overview":
      return <PlatformOverviewSlide meta={meta} />;
    case "student-experience":
      return <StudentExperienceSlide meta={meta} />;
    case "ai-study":
      return <AIStudySlide meta={meta} />;
    case "learning-materials":
      return <LearningMaterialsSlide meta={meta} />;
    case "examination-preparation":
      return <ExaminationSlide meta={meta} />;
    case "question-bank":
      return <QuestionBankSlide meta={meta} />;
    case "gamification":
      return <GamificationSlide meta={meta} />;
    case "rewards-earning":
      return <RewardsSlide meta={meta} />;
    case "payments":
      return <PaymentsSlide meta={meta} />;
    case "admin-dashboard":
      return <AdminDashboardSlide meta={meta} />;
    case "technology-stack":
      return <TechnologySlide meta={meta} />;
    case "system-architecture":
      return <ArchitectureSlide meta={meta} />;
    case "ai-architecture":
      return <AIFlowSlide meta={meta} />;
    case "database-infrastructure":
      return <InfrastructureSlide meta={meta} />;
    case "security-reliability":
      return <SecuritySlide meta={meta} />;
    case "business-model":
      return <BusinessModelSlide meta={meta} />;
    case "market-audience":
      return <MarketAudienceSlide meta={meta} />;
    case "roadmap":
      return <RoadmapSlide meta={meta} />;
    case "challenges-lessons":
      return <ChallengesSlide meta={meta} />;
    case "future-vision":
      return <FutureVisionSlide meta={meta} />;
    case "closing":
      return <ClosingSlide meta={meta} />;
    default:
      return <CoverSlide meta={meta} />;
  }
}
