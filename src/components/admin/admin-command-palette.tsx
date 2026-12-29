import { useEffect, useState } from "react";
import {
  Banknote,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Crown,
  Download,
  FileSpreadsheet,
  FolderTree,
  Gift,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  Mail,
  Megaphone,
  Moon,
  PanelTop,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Settings,
  Share2,
  Shield,
  Sparkles,
  Sun,
  TestTube2,
  Trophy,
  Users,
  Wallet,
  Zap,
  FileImage,
  Newspaper,
  Palette,
} from "lucide-react";

import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command";
import type { AdminDashboardState } from "@/hooks/use-admin-dashboard";
import { useAdminAccess } from "@/hooks/use-admin-access";
import type { AdminSection } from "@/lib/admin-types";

const SECTIONS: {
  section: AdminSection;
  label: string;
  icon: typeof LayoutDashboard;
  keywords: string[];
}[] = [
  {
    section: "overview",
    label: "Platform Overview",
    icon: LayoutDashboard,
    keywords: ["home", "stats", "dashboard", "kpi"],
  },
  {
    section: "students",
    label: "Student Management",
    icon: Users,
    keywords: ["users", "scholars", "accounts", "profiles"],
  },
  {
    section: "content",
    label: "Content & Textbooks Library",
    icon: BookOpen,
    keywords: ["books", "curriculum", "pdf", "moe"],
  },
  {
    section: "categories",
    label: "Book Categories & Tracks",
    icon: FolderTree,
    keywords: ["genres", "tracks", "natural", "social"],
  },
  {
    section: "siteContent",
    label: "Public Site Content",
    icon: PanelTop,
    keywords: ["landing", "hero", "homepage", "faq"],
  },
  {
    section: "pastExams",
    label: "Past Papers (Blog Archive)",
    icon: FileImage,
    keywords: ["past exams", "blog papers", "uploads", "papers", "photos"],
  },
  {
    section: "blog",
    label: "Blog & Articles",
    icon: Newspaper,
    keywords: ["posts", "articles", "news", "write", "publish"],
  },
  {
    section: "exams",
    label: "Mock Exams",
    icon: ClipboardList,
    keywords: ["tests", "quizzes", "questions", "freshman", "chapter", "mock"],
  },
  {
    section: "exitExams",
    label: "Exit Exams",
    icon: GraduationCap,
    keywords: [
      "exit exam",
      "moe",
      "degree",
      "cs",
      "law",
      "nursing",
      "accounting",
      "2019",
      "sittings",
    ],
  },
  {
    section: "aiStudy",
    label: "AI Study & Provider APIs",
    icon: Sparkles,
    keywords: ["gemini", "openai", "claude", "prompts"],
  },
  {
    section: "rewards",
    label: "Rewards Hub, Rates & Badges",
    icon: Gift,
    keywords: [
      "shop",
      "perks",
      "store",
      "items",
      "xp rate",
      "badges",
      "claims",
      "vouchers",
      "economy",
    ],
  },
  {
    section: "leaderboard",
    label: "Leaderboard Management",
    icon: Trophy,
    keywords: [
      "leaderboard",
      "rankings",
      "podium",
      "seasons",
      "prizes",
      "snapshots",
      "hall of fame",
      "anomalies",
      "analytics",
    ],
  },
  {
    section: "frames",
    label: "3D Profile Frames",
    icon: Crown,
    keywords: ["avatars", "cosmetics", "glow", "rarity"],
  },
  {
    section: "certificates",
    label: "Certificates & Credentials",
    icon: GraduationCap,
    keywords: ["diplomas", "accreditation", "badges"],
  },
  {
    section: "ads",
    label: "Sponsor Banner Ads",
    icon: Megaphone,
    keywords: ["advertisements", "sponsors", "campaigns"],
  },
  {
    section: "inquiries",
    label: "Contact & Promotion Inquiries",
    icon: Mail,
    keywords: ["contact", "inquiries", "promotion requests", "advertise", "messages", "inbox"],
  },
  {
    section: "roles",
    label: "Roles & Access Requests",
    icon: Shield,
    keywords: ["rbac", "roles", "permissions", "requests", "promote", "editor", "author", "admin"],
  },
  {
    section: "broadcasts",
    label: "Broadcast Notifications",
    icon: Radio,
    keywords: ["broadcast", "announce", "notify", "bell", "push", "students", "university"],
  },
  {
    section: "integrations",
    label: "API Keys & Integrations",
    icon: KeyRound,
    keywords: ["adsense", "webhooks", "tokens"],
  },
  {
    section: "withdrawals",
    label: "Bank & USDT Withdrawals",
    icon: Banknote,
    keywords: ["cashout", "payouts", "telebirr", "cbe"],
  },
  {
    section: "referrals",
    label: "Referral & Ambassador Hub",
    icon: Share2,
    keywords: ["invites", "affiliates", "bonuses"],
  },
  {
    section: "analytics",
    label: "Platform Analytics & KPIs",
    icon: BarChart3,
    keywords: ["trends", "charts", "graphs", "metrics"],
  },
  {
    section: "moderation",
    label: "Anti-Cheating & Exam Proctoring",
    icon: Shield,
    keywords: [
      "flags",
      "reports",
      "cheating",
      "abuse",
      "anti-cheat",
      "proctor",
      "tab-switch",
      "copy-paste",
      "fraud",
      "lockdown",
    ],
  },
  {
    section: "settings",
    label: "Platform Settings & Rules",
    icon: Settings,
    keywords: ["configuration", "defaults", "limits"],
  },
  {
    section: "appearance",
    label: "Theme Management (Appearance)",
    icon: Palette,
    keywords: ["theme", "themes", "colors", "season", "holiday", "decorations", "schedule"],
  },
  {
    section: "tests",
    label: "System Health & Tests",
    icon: TestTube2,
    keywords: ["e2e", "diagnostics", "integrity"],
  },
];

export function AdminCommandPalette({ admin }: { admin: AdminDashboardState }) {
  const { canAccess } = useAdminAccess();
  const {
    commandPaletteOpen,
    setCommandPaletteOpen,
    setSection,
    openQuickAction,
    users,
    exams,
    content,
    openFlags,
    unsyncedContent,
    pendingWithdrawals,
    resolveAllFlags,
    syncAllContent,
    exportFullSystemSnapshot,
    exportReport,
    setProfileUser,
    openExamManager,
    openEdit,
  } = admin;

  // Global Ctrl+K / Cmd+K listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [setCommandPaletteOpen]);

  const handleSelect = (cb: () => void) => {
    setCommandPaletteOpen(false);
    cb();
  };

  const toggleTheme = () => {
    const isDark = document.documentElement.classList.contains("dark");
    if (isDark) {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("study2earn-theme", "light");
    } else {
      document.documentElement.classList.add("dark");
      localStorage.setItem("study2earn-theme", "dark");
    }
    window.dispatchEvent(new Event("study2earn-theme-change"));
  };

  return (
    <CommandDialog open={commandPaletteOpen} onOpenChange={setCommandPaletteOpen}>
      <CommandInput placeholder="Type a command, search students, exams, or jump to section..." />
      <CommandList className="max-h-[380px]">
        <CommandEmpty>No matching commands or resources found.</CommandEmpty>

        {/* Quick Batch Operations */}
        <CommandGroup heading="⚡ Instant Administrative Actions">
          {canAccess("content") && unsyncedContent > 0 && (
            <CommandItem
              onSelect={() => handleSelect(syncAllContent)}
              className="text-blue-600 dark:text-blue-400 font-medium"
            >
              <RefreshCw className="mr-2 size-4 text-blue-500" />
              <span>Sync All Textbooks to Student Catalog ({unsyncedContent})</span>
              <CommandShortcut>Batch</CommandShortcut>
            </CommandItem>
          )}

          {canAccess("moderation") && openFlags > 0 && (
            <CommandItem
              onSelect={() => handleSelect(resolveAllFlags)}
              className="text-rose-600 dark:text-rose-400 font-medium"
            >
              <Shield className="mr-2 size-4 text-rose-500" />
              <span>Resolve Open Moderation Flags ({openFlags})</span>
              <CommandShortcut>Batch</CommandShortcut>
            </CommandItem>
          )}

          {canAccess("withdrawals") && pendingWithdrawals > 0 && (
            <CommandItem
              onSelect={() => handleSelect(() => setSection("withdrawals"))}
              className="text-emerald-600 dark:text-emerald-400 font-medium"
            >
              <Banknote className="mr-2 size-4 text-emerald-500" />
              <span>Process Pending Withdrawals ({pendingWithdrawals})</span>
              <CommandShortcut>Payouts</CommandShortcut>
            </CommandItem>
          )}

          {canAccess("exams") && (
            <CommandItem onSelect={() => handleSelect(() => openQuickAction("publishExam"))}>
              <Plus className="mr-2 size-4 text-violet-600" />
              <span>Create New Mock Exam</span>
              <CommandShortcut>Create</CommandShortcut>
            </CommandItem>
          )}

          {canAccess("content") && (
            <CommandItem onSelect={() => handleSelect(() => openQuickAction("uploadContent"))}>
              <Plus className="mr-2 size-4 text-emerald-600" />
              <span>Upload MoE Textbook / Slides</span>
              <CommandShortcut>Upload</CommandShortcut>
            </CommandItem>
          )}

          {canAccess("rewards") && (
            <CommandItem onSelect={() => handleSelect(() => openQuickAction("createReward"))}>
              <Gift className="mr-2 size-4 text-amber-600" />
              <span>Create Reward Catalog Item</span>
              <CommandShortcut>Reward</CommandShortcut>
            </CommandItem>
          )}

          {canAccess("aiStudy") && (
            <>
              <CommandItem
                onSelect={() =>
                  handleSelect(() => {
                    setSection("aiStudy");
                    const url = new URL(window.location.href);
                    url.searchParams.set("section", "aiStudy");
                    url.searchParams.set("tab", "prompts");
                    window.history.replaceState({}, "", url.toString());
                    window.dispatchEvent(new PopStateEvent("popstate"));
                  })
                }
              >
                <Sparkles className="mr-2 size-4 text-emerald-600" />
                <span>AI Prompt Management (14 Categories &amp; Versions)</span>
                <CommandShortcut>AI</CommandShortcut>
              </CommandItem>
              <CommandItem
                onSelect={() =>
                  handleSelect(() => {
                    setSection("aiStudy");
                    const url = new URL(window.location.href);
                    url.searchParams.set("section", "aiStudy");
                    url.searchParams.set("tab", "configs");
                    window.history.replaceState({}, "", url.toString());
                    window.dispatchEvent(new PopStateEvent("popstate"));
                  })
                }
              >
                <Settings className="mr-2 size-4 text-sky-600" />
                <span>AI Generation Configs (Notes, Cards, Exam Quiz)</span>
                <CommandShortcut>AI</CommandShortcut>
              </CommandItem>
              <CommandItem
                onSelect={() =>
                  handleSelect(() => {
                    setSection("aiStudy");
                    const url = new URL(window.location.href);
                    url.searchParams.set("section", "aiStudy");
                    url.searchParams.set("tab", "quality");
                    window.history.replaceState({}, "", url.toString());
                    window.dispatchEvent(new PopStateEvent("popstate"));
                  })
                }
              >
                <CheckCircle2 className="mr-2 size-4 text-violet-600" />
                <span>AI Quality Control Telemetry</span>
                <CommandShortcut>AI</CommandShortcut>
              </CommandItem>
              <CommandItem
                onSelect={() =>
                  handleSelect(() => {
                    setSection("aiStudy");
                    const url = new URL(window.location.href);
                    url.searchParams.set("section", "aiStudy");
                    url.searchParams.set("tab", "test");
                    window.history.replaceState({}, "", url.toString());
                    window.dispatchEvent(new PopStateEvent("popstate"));
                  })
                }
              >
                <Zap className="mr-2 size-4 text-amber-600" />
                <span>Open AI Prompt Sandbox &amp; Version Tester</span>
                <CommandShortcut>Test</CommandShortcut>
              </CommandItem>
            </>
          )}

          {canAccess("broadcasts") && (
            <CommandItem onSelect={() => handleSelect(() => setSection("broadcasts"))}>
              <Radio className="mr-2 size-4 text-rose-600" />
              <span>Send Broadcast Notification (12 Templates)</span>
              <CommandShortcut>Notify</CommandShortcut>
            </CommandItem>
          )}

          {canAccess("integrations") && (
            <CommandItem onSelect={() => handleSelect(() => setSection("integrations"))}>
              <KeyRound className="mr-2 size-4 text-indigo-600" />
              <span>Check Cloudflare &amp; Database Health</span>
              <CommandShortcut>Status</CommandShortcut>
            </CommandItem>
          )}

          {canAccess("rewards") && (
            <CommandItem onSelect={() => handleSelect(() => setSection("rewards"))}>
              <Sparkles className="mr-2 size-4 text-sky-600" />
              <span>Open /rewards Hub, Rates &amp; Badges Control</span>
              <CommandShortcut>Hub</CommandShortcut>
            </CommandItem>
          )}

          {canAccess("settings") && (
            <CommandItem onSelect={() => handleSelect(exportFullSystemSnapshot)}>
              <Download className="mr-2 size-4 text-brand-gold" />
              <span>Export Full Platform Backup (JSON)</span>
              <CommandShortcut>Backup</CommandShortcut>
            </CommandItem>
          )}

          {canAccess("students") && (
            <CommandItem onSelect={() => handleSelect(() => exportReport("csv"))}>
              <FileSpreadsheet className="mr-2 size-4 text-emerald-600" />
              <span>Export Students Database (CSV)</span>
              <CommandShortcut>Export</CommandShortcut>
            </CommandItem>
          )}

          {canAccess("withdrawals") && (
            <CommandItem onSelect={() => handleSelect(() => exportReport("withdrawals"))}>
              <FileSpreadsheet className="mr-2 size-4 text-amber-600" />
              <span>Export Withdrawals Report (CSV)</span>
              <CommandShortcut>Export</CommandShortcut>
            </CommandItem>
          )}

          <CommandItem onSelect={() => handleSelect(toggleTheme)}>
            <Moon className="mr-2 size-4 text-slate-500" />
            <span>Toggle Dark / Light Theme</span>
            <CommandShortcut>Theme</CommandShortcut>
          </CommandItem>
        </CommandGroup>

        <CommandSeparator />

        {/* Section Navigation */}
        <CommandGroup heading="🧭 Jump to Platform Section">
          {SECTIONS.filter((item) => canAccess(item.section)).map((item) => (
            <CommandItem
              key={item.section}
              keywords={item.keywords}
              onSelect={() => handleSelect(() => setSection(item.section))}
            >
              <item.icon className="mr-2 size-4 text-slate-500 dark:text-slate-400" />
              <span>{item.label}</span>
            </CommandItem>
          ))}
        </CommandGroup>

        {/* Search Students */}
        {canAccess("students") && (
          <>
            <CommandSeparator />
            <CommandGroup heading="🎓 Registered Students">
              {users.slice(0, 6).map((u) => (
                <CommandItem
                  key={u.id}
                  keywords={[u.name, u.university, u.program, u.id]}
                  onSelect={() => handleSelect(() => setProfileUser(u))}
                >
                  <Users className="mr-2 size-4 text-blue-500" />
                  <div className="flex flex-1 items-center justify-between">
                    <span>{u.name}</span>
                    <span className="text-[11px] text-muted-foreground">{u.university}</span>
                  </div>
                  <CommandShortcut>{u.xp} XP</CommandShortcut>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}

        {/* Search Mock Exams */}
        {canAccess("exams") && (
          <>
            <CommandSeparator />
            <CommandGroup heading="📝 Mock Exams Bank">
              {exams.slice(0, 6).map((e) => (
                <CommandItem
                  key={e.id}
                  keywords={[e.title, e.subject, e.courseId]}
                  onSelect={() => handleSelect(() => openExamManager(e))}
                >
                  <ClipboardList className="mr-2 size-4 text-violet-500" />
                  <div className="flex flex-1 items-center justify-between">
                    <span>{e.title}</span>
                    <span className="text-[11px] text-muted-foreground">{e.subject}</span>
                  </div>
                  <CommandShortcut>{e.questions} Qs</CommandShortcut>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}

        {/* Search Content */}
        {canAccess("content") && (
          <>
            <CommandSeparator />
            <CommandGroup heading="📚 MoE Textbooks & Study Materials">
              {content.slice(0, 6).map((c) => (
                <CommandItem
                  key={c.id}
                  keywords={[c.name, c.category, c.short]}
                  onSelect={() => handleSelect(() => openEdit({ type: "content", item: c }))}
                >
                  <BookOpen className="mr-2 size-4 text-emerald-500" />
                  <div className="flex flex-1 items-center justify-between">
                    <span>{c.name}</span>
                    <span className="text-[11px] text-muted-foreground">{c.category}</span>
                  </div>
                  <CommandShortcut>{c.pages} pp</CommandShortcut>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}
      </CommandList>
    </CommandDialog>
  );
}
