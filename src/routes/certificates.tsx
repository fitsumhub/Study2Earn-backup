import { createFileRoute, Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { ChevronRight, Home } from "lucide-react";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import { RequireAuthClient } from "@/components/require-auth-client";
import { CertificatesSection } from "@/components/certificates/CertificatesSection";
import { buildSeoHead, buildBreadcrumbSchema, JsonLd } from "@/lib/seo-metadata";

export const Route = createFileRoute("/certificates")({
  head: () =>
    buildSeoHead({
      title: "Academic Certificates & Exit Exam Honors — Study2Earn",
      description:
        "Official accredited certificates earned through verified study reading hours, MoE exit exams, and curriculum chapter mastery.",
      path: "/certificates",
      keywords:
        "Ethiopian academic certificate, university exit exam certificate, study verification credentials, student honors Ethiopia",
    }),
  component: CertificatesPage,
});

function CertificatesPage() {
  const navigate = useNavigate();
  const queryCert = useRouterState({
    select: (s) => (s.location.search as Record<string, string | undefined> | undefined)?.cert,
  });

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <JsonLd
        data={buildBreadcrumbSchema([
          { name: "Home", path: "/" },
          { name: "Certificates", path: "/certificates" },
        ])}
      />
      <SiteHeader />
      <RequireAuthClient redirectTo="/certificates">
        <main className="flex-1 mx-auto max-w-7xl px-4 sm:px-6 py-6 sm:py-8 w-full space-y-5">
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400"
          >
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-1 hover:text-brand-navy dark:hover:text-white transition-colors"
            >
              <Home className="size-3.5" />
              <span>Dashboard</span>
            </Link>
            <ChevronRight className="size-3.5 text-slate-400" />
            <Link
              to="/rewards"
              className="hover:text-brand-navy dark:hover:text-white transition-colors"
            >
              Rewards
            </Link>
            <ChevronRight className="size-3.5 text-slate-400" />
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              Academic Certificates
            </span>
          </nav>

          <CertificatesSection
            initialCertCode={queryCert}
            onNavigateToExams={() => navigate({ to: "/exams" })}
          />
        </main>
      </RequireAuthClient>
      <SiteFooter />
    </div>
  );
}
