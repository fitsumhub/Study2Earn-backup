import { useQuery } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import {
  BookMarked,
  BookOpen,
  Building2,
  CornerDownLeft,
  FileText,
  Folder,
  GraduationCap,
  History,
  Languages,
  Newspaper,
  PenSquare,
  Search,
  Tag,
  TrendingUp,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { getUnreadCountFn } from "@/lib/api/hub.functions";
import { suggestFn } from "@/lib/api/search.functions";
import { unwrap } from "@/lib/api/client";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useLang } from "@/hooks/use-lang";
import { usePlatformSession } from "@/hooks/use-platform-session";
import { isStaffRole } from "@/lib/platform/constants";
import type { SearchEntity, SuggestionDto } from "@/lib/platform/types";
import { cn } from "@/lib/utils";

const ICONS: Record<SearchEntity, typeof Search> = {
  article: Newspaper,
  exam: FileText,
  course: BookOpen,
  university: Building2,
  department: GraduationCap,
  category: Folder,
  tag: Tag,
};

type Row = {
  key: string;
  label: string;
  sub?: string | null;
  icon: typeof Search;
  go: () => void;
  kind: "search" | "item" | "recent" | "popular";
};

/** Global "find anything" box: live suggestions, the member's recent searches, then a full results page. */
export function SearchDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const router = useRouter();
  const { t } = useLang();
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const { user } = usePlatformSession();

  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(q.trim()), 160);
    return () => window.clearTimeout(id);
  }, [q]);

  useEffect(() => {
    if (open) {
      setQ("");
      setDebounced("");
      setActive(0);
    }
  }, [open]);

  const sug = useQuery({
    queryKey: ["platform", "suggest", debounced, user?.id ?? "anon"],
    queryFn: () => unwrap(suggestFn({ data: { q: debounced } })),
    enabled: open,
    staleTime: 30_000,
    placeholderData: (prev) => prev,
  });

  const navigate = useCallback(
    (href: string) => {
      onOpenChange(false);
      router.history.push(href);
    },
    [router, onOpenChange],
  );

  const rows: Row[] = [];
  const typed = q.trim();
  if (typed) {
    rows.push({
      key: "all",
      label: `${t("search.button")} “${typed}”`,
      icon: Search,
      kind: "search",
      go: () => navigate(`/search?q=${encodeURIComponent(typed)}`),
    });
  }
  const data = sug.data;
  if (data) {
    const asRow = (s: SuggestionDto, kind: Row["kind"]): Row => ({
      key: `${kind}-${s.type}-${s.url}`,
      label: s.title,
      sub: s.subtitle,
      icon: ICONS[s.type] ?? Search,
      kind,
      go: () => navigate(s.url),
    });
    if (typed) data.items.forEach((s) => rows.push(asRow(s, "item")));
    data.recent
      .filter((r) => !typed || r.toLowerCase().includes(typed.toLowerCase()))
      .slice(0, typed ? 3 : 6)
      .forEach((r) =>
        rows.push({
          key: `recent-${r}`,
          label: r,
          icon: History,
          kind: "recent",
          go: () => navigate(`/search?q=${encodeURIComponent(r)}`),
        }),
      );
    if (!typed) data.popular.forEach((s) => rows.push(asRow(s, "popular")));
  }

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(rows.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      (rows[active] ?? rows[0])?.go();
    }
  };

  useEffect(() => setActive(0), [debounced]);

  const sections: Array<{ title: string; kinds: Row["kind"][] }> = [
    { title: "", kinds: ["search"] },
    { title: "Suggestions", kinds: ["item"] },
    { title: t("search.recent"), kinds: ["recent"] },
    { title: t("search.popular"), kinds: ["popular"] },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="top-[14%] max-w-xl translate-y-0 gap-0 overflow-hidden p-0 [&>button]:hidden"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          inputRef.current?.focus();
        }}
      >
        <DialogTitle className="sr-only">{t("nav.search")}</DialogTitle>
        <DialogDescription className="sr-only">
          Search articles, past exams, courses and universities
        </DialogDescription>
        <div className="flex items-center gap-2 border-b border-slate-200 px-4 dark:border-slate-800">
          <Search className="size-5 shrink-0 text-slate-400" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onKey}
            placeholder={t("search.placeholder")}
            aria-label={t("nav.search")}
            role="combobox"
            aria-expanded="true"
            aria-controls="search-results"
            maxLength={120}
            className="h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-slate-400"
          />
          <kbd className="hidden rounded border border-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 sm:block dark:border-slate-700">
            ESC
          </kbd>
        </div>
        <div id="search-results" role="listbox" className="max-h-[60vh] overflow-y-auto p-2">
          {rows.length === 0 && (
            <p className="px-3 py-8 text-center text-sm text-slate-500">
              {sug.isFetching
                ? t("common.loading")
                : typed
                  ? t("search.noResults", { q: typed })
                  : t("search.placeholder")}
            </p>
          )}
          {sections.map((s) => {
            const list = rows.filter((r) => s.kinds.includes(r.kind));
            if (!list.length) return null;
            return (
              <div key={s.title || "top"} className="mb-1">
                {s.title && (
                  <p className="flex items-center gap-1.5 px-3 pb-1 pt-2 text-[11px] font-bold uppercase tracking-wide text-slate-400">
                    {s.kinds[0] === "popular" && <TrendingUp className="size-3" />}
                    {s.title}
                  </p>
                )}
                {list.map((r) => {
                  const idx = rows.indexOf(r);
                  const Icon = r.icon;
                  return (
                    <button
                      key={r.key}
                      type="button"
                      role="option"
                      aria-selected={idx === active}
                      onMouseEnter={() => setActive(idx)}
                      onClick={r.go}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition",
                        idx === active
                          ? "bg-sky-50 dark:bg-sky-950/40"
                          : "hover:bg-slate-50 dark:hover:bg-slate-900",
                      )}
                    >
                      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-500 dark:bg-slate-800">
                        <Icon className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{r.label}</span>
                        {r.sub && (
                          <span className="block truncate text-xs text-slate-500">{r.sub}</span>
                        )}
                      </span>
                      {idx === active && (
                        <CornerDownLeft className="size-3.5 shrink-0 text-slate-400" />
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}

const iconBtn =
  "group/tool relative inline-flex size-9 items-center justify-center rounded-xl text-slate-500 transition-all duration-200 hover:bg-sky-500/15 hover:text-sky-600 hover:ring-1 hover:ring-sky-400/45 hover:scale-110 hover:-translate-y-0.5 hover:shadow-[0_6px_16px_-4px_rgba(14,165,233,0.3)] active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:text-slate-400 dark:hover:bg-sky-400/20 dark:hover:text-sky-300";

/** Search, language and member shortcuts that sit next to the theme toggle in the site header. */
export function HeaderTools() {
  const router = useRouter();
  const { lang, setLang, t } = useLang();
  const { user } = usePlatformSession();
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const showUser = mounted ? user : null;
  const showLang = mounted ? lang : "en";

  // "/" or Ctrl/Cmd+K opens search from anywhere (unless the person is typing in a field).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const typing =
        !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
      if ((e.key === "k" && (e.ctrlKey || e.metaKey)) || (e.key === "/" && !typing)) {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const unread = useQuery({
    queryKey: ["platform", "unread", showUser?.id ?? "anon"],
    queryFn: async () => (await unwrap(getUnreadCountFn())).unread,
    enabled: !!showUser,
    refetchInterval: 90_000,
    staleTime: 30_000,
  });

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={iconBtn}
        aria-label={`${t("nav.search")} (/)`}
        title={`${t("nav.search")}  ( / )`}
      >
        <Search className="size-[18px] transition-transform duration-200 group-hover/tool:scale-110" />
      </button>
      <button
        type="button"
        onClick={() => setLang(showLang === "en" ? "am" : "en")}
        className={cn(iconBtn, "hidden w-auto gap-1 px-2 text-xs font-bold sm:inline-flex")}
        aria-label={`${t("common.language")}: ${showLang === "en" ? "አማርኛ" : "English"}`}
        title={t("common.language")}
      >
        <Languages className="size-4 transition-transform duration-200 group-hover/tool:scale-110" />
        <span aria-hidden="true">{showLang === "en" ? "አማ" : "EN"}</span>
      </button>
      {showUser && (
        <button
          type="button"
          onClick={() => router.history.push("/account")}
          className={cn(iconBtn, "hidden sm:inline-flex")}
          aria-label={t("nav.account")}
          title={t("nav.account")}
        >
          <BookMarked className="size-[18px] transition-transform duration-200 group-hover/tool:scale-110" />
          {(unread.data ?? 0) > 0 && (
            <span
              className="absolute right-1 top-1 size-2.5 rounded-full bg-rose-500 ring-2 ring-white dark:ring-slate-950"
              aria-label={`${unread.data} unread`}
            />
          )}
        </button>
      )}
      {showUser && isStaffRole(showUser.role) && (
        <button
          type="button"
          onClick={() => router.history.push("/cms")}
          className={cn(iconBtn, "hidden lg:inline-flex")}
          aria-label="Studio"
          title="Studio — manage articles & past exams"
        >
          <PenSquare className="size-[18px] transition-transform duration-200 group-hover/tool:scale-110" />
        </button>
      )}
      <SearchDialog open={open} onOpenChange={setOpen} />
    </>
  );
}

/** The same shortcuts, as rows inside the mobile drawer. */
export function DrawerExtras({ onNavigate }: { onNavigate: () => void }) {
  const router = useRouter();
  const { lang, setLang, t } = useLang();
  const { user } = usePlatformSession();
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);
  const showUser = mounted ? user : null;
  const showLang = mounted ? lang : "en";
  const row =
    "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-brand-navy dark:text-slate-300 dark:hover:bg-slate-800";
  const go = (href: string) => {
    onNavigate();
    router.history.push(href);
  };
  return (
    <div className="mt-2 space-y-1 border-t border-slate-100 pt-2 dark:border-slate-800">
      <button type="button" className={row} onClick={() => go("/search")}>
        <Search className="size-4 shrink-0" /> {t("nav.search")}
      </button>
      {showUser && (
        <button type="button" className={row} onClick={() => go("/account")}>
          <BookMarked className="size-4 shrink-0" /> {t("nav.account")}
        </button>
      )}
      {showUser && isStaffRole(showUser.role) && (
        <button type="button" className={row} onClick={() => go("/cms")}>
          <PenSquare className="size-4 shrink-0" /> Studio
        </button>
      )}
      <button
        type="button"
        className={row}
        onClick={() => setLang(showLang === "en" ? "am" : "en")}
      >
        <Languages className="size-4 shrink-0" /> {showLang === "en" ? "አማርኛ" : "English"}
      </button>
    </div>
  );
}
