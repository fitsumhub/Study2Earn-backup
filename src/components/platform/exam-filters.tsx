import { useRouter } from "@tanstack/react-router";
import { ChevronDown, Search as SearchIcon, ShieldCheck, SlidersHorizontal, X } from "lucide-react";
import { useEffect, useId, useState, type FormEvent, type ReactNode } from "react";

import { useLang } from "@/hooks/use-lang";
import {
  EXAM_LANGUAGE_LABELS,
  EXAM_TYPE_LABELS,
  SEMESTER_LABELS,
  pick as pickLabel,
} from "@/lib/platform/constants";
import { activeFilterCount, examHref, type ExamSearch } from "@/lib/platform/exam-query";
import type { ExamFacetsDto } from "@/lib/platform/types";
import { cn } from "@/lib/utils";
import { yearLabel } from "./cards";
import { AppLink } from "./ui";

const selectCls =
  "h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 shadow-sm outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:ring-sky-900";

function Field({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={htmlFor}
        className="block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400"
      >
        {label}
      </label>
      {children}
    </div>
  );
}

/** Navigate to a filtered URL (and back to page 1). */
export function useExamNavigate(base: string, search: ExamSearch) {
  const router = useRouter();
  return (patch: Partial<ExamSearch>) => {
    // A filter changes the list in place, so the reader is not thrown back to the top of the page.
    const href = examHref(base, { ...search, page: undefined, ...patch });
    void router.navigate({ href, resetScroll: false });
  };
}

/**
 * The filter column. Every dropdown shows only choices that lead somewhere (the server counts each
 * facet with all the OTHER filters applied), and every change is a normal URL, so the result can be
 * shared, bookmarked and reloaded.
 */
export function ExamFilterPanel({
  facets,
  search,
  base = "/past-exams",
  className,
  hideQuickFilters = false,
}: {
  facets: ExamFacetsDto;
  search: ExamSearch;
  base?: string;
  className?: string;
  /** Leave out format and answer key when the page already offers them above the results. */
  hideQuickFilters?: boolean;
}) {
  const { lang, t, text } = useLang();
  const go = useExamNavigate(base, search);
  const uid = useId();
  const count = activeFilterCount(search) - (search.q ? 1 : 0);
  const [open, setOpen] = useState(false);
  const secondaryCount =
    Number(!!search.faculty) +
    Number(!!search.department) +
    Number(!!search.semester) +
    Number(!!search.language) +
    Number(!hideQuickFilters && !!search.format);
  const [moreOpen, setMoreOpen] = useState(secondaryCount > 0);

  // A phone shows the panel collapsed; close it again after a choice navigates.
  useEffect(
    () => setOpen(false),
    [
      search.university,
      search.faculty,
      search.department,
      search.course,
      search.year,
      search.semester,
      search.type,
      search.language,
      search.answers,
      search.format,
    ],
  );

  const id = (n: string) => `${uid}-${n}`;
  // Keep a selected value visible even if the other filters now give it zero matches.
  const keep = (value: string | undefined, list: Array<{ slug: string }>) =>
    value && !list.some((x) => x.slug === value) ? <option value={value}>{value}</option> : null;

  return (
    <div className={className}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={id("panel")}
        className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold shadow-sm lg:hidden dark:border-slate-700 dark:bg-slate-900"
      >
        <span className="inline-flex items-center gap-2">
          <SlidersHorizontal className="size-4 text-sky-600" /> {t("common.filters")}
          {count > 0 && (
            <span className="rounded-full bg-sky-600 px-2 py-0.5 text-xs text-white">{count}</span>
          )}
        </span>
        <ChevronDown className={cn("size-4 transition", open && "rotate-180")} />
      </button>

      <div
        id={id("panel")}
        className={cn(
          "mt-3 space-y-4 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm lg:sticky lg:top-20 lg:mt-0 dark:border-slate-800 dark:bg-slate-900",
          open ? "block" : "hidden",
          "lg:block",
        )}
      >
        <div className="hidden items-center justify-between lg:flex">
          <h2 className="inline-flex items-center gap-2 font-serif text-lg font-bold">
            <SlidersHorizontal className="size-4 text-sky-600" /> {t("common.filters")}
          </h2>
          {count > 0 && (
            <AppLink
              keepScroll
              href={examHref(base, { q: search.q, sort: search.sort })}
              className="text-xs font-semibold text-sky-700 hover:underline dark:text-sky-300"
            >
              {t("common.clearFilters")}
            </AppLink>
          )}
        </div>

        <Field label={t("exams.university")} htmlFor={id("uni")}>
          <select
            id={id("uni")}
            className={selectCls}
            value={search.university ?? ""}
            onChange={(e) => go({ university: e.target.value || undefined })}
          >
            <option value="">{t("exams.allUniversities")}</option>
            {keep(search.university, facets.universities)}
            {facets.universities.map((u) => (
              <option key={u.slug} value={u.slug}>
                {text(u.name, u.nameAm)} ({u.count})
              </option>
            ))}
          </select>
        </Field>

        <Field label={t("exams.course")} htmlFor={id("crs")}>
          <select
            id={id("crs")}
            className={selectCls}
            value={search.course ?? ""}
            onChange={(e) => go({ course: e.target.value || undefined })}
          >
            <option value="">{t("exams.allCourses")}</option>
            {keep(search.course, facets.courses)}
            {facets.courses.map((c) => (
              <option key={c.slug} value={c.slug}>
                {text(c.name, c.nameAm)}
                {c.code ? ` (${c.code})` : ""} · {c.count}
              </option>
            ))}
          </select>
        </Field>

        <Field label={t("exams.year")} htmlFor={id("yr")}>
          <select
            id={id("yr")}
            className={selectCls}
            value={search.year ?? ""}
            onChange={(e) => go({ year: e.target.value ? Number(e.target.value) : undefined })}
          >
            <option value="">{t("exams.allYears")}</option>
            {search.year && !facets.years.some((y) => y.year === search.year) && (
              <option value={search.year}>{yearLabel(search.year, lang)}</option>
            )}
            {facets.years.map((y) => (
              <option key={y.year} value={y.year}>
                {y.year - 7} {t("exams.ec")} ({y.count})
              </option>
            ))}
          </select>
        </Field>

        <Field label={t("exams.type")} htmlFor={id("typ")}>
          <select
            id={id("typ")}
            className={selectCls}
            value={search.type ?? ""}
            onChange={(e) => go({ type: (e.target.value || undefined) as ExamSearch["type"] })}
          >
            <option value="">{t("exams.allTypes")}</option>
            {search.type && !facets.types.some((x) => x.type === search.type) && (
              <option value={search.type}>{pickLabel(EXAM_TYPE_LABELS[search.type], lang)}</option>
            )}
            {facets.types.map((x) => (
              <option key={x.type} value={x.type}>
                {pickLabel(EXAM_TYPE_LABELS[x.type], lang)} ({x.count})
              </option>
            ))}
          </select>
        </Field>

        <div className="border-t border-slate-100 pt-2 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setMoreOpen((v) => !v)}
            aria-expanded={moreOpen}
            className="flex w-full items-center justify-between py-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 transition hover:text-sky-700 dark:text-slate-400 dark:hover:text-sky-300"
          >
            <span className="inline-flex items-center gap-1.5">
              {t("exams.moreFilters")}
              {secondaryCount > 0 && (
                <span className="rounded-full bg-sky-600 px-1.5 py-0.2 text-[10px] font-bold text-white">
                  {secondaryCount}
                </span>
              )}
            </span>
            <ChevronDown
              className={cn("size-3.5 transition-transform", moreOpen && "rotate-180")}
            />
          </button>

          {moreOpen && (
            <div className="mt-2.5 space-y-3.5">
              {!hideQuickFilters && (
                <Field label={t("exams.format")} htmlFor={id("fmt")}>
                  <select
                    id={id("fmt")}
                    className={selectCls}
                    value={search.format ?? ""}
                    onChange={(e) =>
                      go({ format: (e.target.value || undefined) as ExamSearch["format"] })
                    }
                  >
                    <option value="">{t("exams.allFormats")}</option>
                    <option value="photos">{t("exams.formatPhotos")}</option>
                    <option value="pdf">{t("exams.formatPdf")}</option>
                    <option value="text">{t("exams.formatText")}</option>
                  </select>
                </Field>
              )}

              <Field label={t("exams.semester")} htmlFor={id("sem")}>
                <select
                  id={id("sem")}
                  className={selectCls}
                  value={search.semester ?? ""}
                  onChange={(e) =>
                    go({ semester: (e.target.value || undefined) as ExamSearch["semester"] })
                  }
                >
                  <option value="">{t("exams.allSemesters")}</option>
                  {search.semester &&
                    !facets.semesters.some((s) => s.semester === search.semester) && (
                      <option value={search.semester}>
                        {pickLabel(SEMESTER_LABELS[search.semester], lang)}
                      </option>
                    )}
                  {facets.semesters.map((s) => (
                    <option key={s.semester} value={s.semester}>
                      {pickLabel(SEMESTER_LABELS[s.semester], lang)} ({s.count})
                    </option>
                  ))}
                </select>
              </Field>

              <Field label={t("exams.faculty")} htmlFor={id("fac")}>
                <select
                  id={id("fac")}
                  className={selectCls}
                  value={search.faculty ?? ""}
                  onChange={(e) =>
                    go({
                      faculty: e.target.value || undefined,
                      department: undefined,
                      course: undefined,
                    })
                  }
                >
                  <option value="">{t("exams.allFaculties")}</option>
                  {keep(search.faculty, facets.faculties)}
                  {facets.faculties.map((f) => (
                    <option key={f.slug} value={f.slug}>
                      {text(f.name, f.nameAm)} ({f.count})
                    </option>
                  ))}
                </select>
              </Field>

              <Field label={t("exams.department")} htmlFor={id("dep")}>
                <select
                  id={id("dep")}
                  className={selectCls}
                  value={search.department ?? ""}
                  onChange={(e) =>
                    go({ department: e.target.value || undefined, course: undefined })
                  }
                >
                  <option value="">{t("exams.allDepartments")}</option>
                  {keep(search.department, facets.departments)}
                  {facets.departments.map((d) => (
                    <option key={d.slug} value={d.slug}>
                      {text(d.name, d.nameAm)} ({d.count})
                    </option>
                  ))}
                </select>
              </Field>

              <Field label={t("exams.language")} htmlFor={id("lng")}>
                <select
                  id={id("lng")}
                  className={selectCls}
                  value={search.language ?? ""}
                  onChange={(e) =>
                    go({ language: (e.target.value || undefined) as ExamSearch["language"] })
                  }
                >
                  <option value="">{t("exams.allLanguages")}</option>
                  {search.language &&
                    !facets.languages.some((x) => x.language === search.language) && (
                      <option value={search.language}>
                        {pickLabel(EXAM_LANGUAGE_LABELS[search.language], lang)}
                      </option>
                    )}
                  {facets.languages.map((x) => (
                    <option key={x.language} value={x.language}>
                      {pickLabel(EXAM_LANGUAGE_LABELS[x.language], lang)} ({x.count})
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          )}
        </div>

        {!hideQuickFilters && (
          <label
            className={cn(
              "flex cursor-pointer items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 text-sm font-medium transition",
              search.answers
                ? "border-emerald-300 bg-emerald-50/70 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
                : "border-slate-200 hover:border-sky-300 dark:border-slate-700",
            )}
          >
            <input
              type="checkbox"
              className="sr-only"
              checked={!!search.answers}
              onChange={(e) => go({ answers: e.target.checked || undefined })}
            />
            <span className="inline-flex min-w-0 items-center gap-2">
              <ShieldCheck
                className={cn(
                  "size-4 shrink-0",
                  search.answers ? "text-emerald-600 dark:text-emerald-400" : "text-slate-400",
                )}
              />
              <span className="truncate">{t("exams.withAnswers")}</span>
              <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {facets.withAnswers}
              </span>
            </span>
            <span
              aria-hidden="true"
              className={cn(
                "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors",
                search.answers ? "bg-emerald-600" : "bg-slate-200 dark:bg-slate-700",
              )}
            >
              <span
                className={cn(
                  "inline-block size-3.5 transform rounded-full bg-white shadow-xs transition-transform",
                  search.answers ? "translate-x-4.5" : "translate-x-1",
                )}
              />
            </span>
          </label>
        )}

        {count > 0 && (
          <AppLink
            keepScroll
            href={examHref(base, { q: search.q, sort: search.sort })}
            className="block rounded-xl border border-slate-200 py-2 text-center text-sm font-semibold text-sky-700 hover:bg-sky-50 lg:hidden dark:border-slate-700 dark:text-sky-300 dark:hover:bg-sky-950/40"
          >
            {t("common.clearFilters")}
          </AppLink>
        )}
      </div>
    </div>
  );
}

/** The selected filters as removable chips (works without the sidebar open — handy on a phone). */
export function ActiveFilterChips({
  facets,
  search,
  base = "/past-exams",
}: {
  facets: ExamFacetsDto;
  search: ExamSearch;
  base?: string;
}) {
  const { lang, t, text } = useLang();
  const chips: Array<{ key: keyof ExamSearch; label: string }> = [];
  const nice = (slug: string) => slug.replace(/-/g, " ");
  if (search.q) chips.push({ key: "q", label: `“${search.q}”` });
  if (search.university) {
    const u = facets.universities.find((x) => x.slug === search.university);
    chips.push({
      key: "university",
      label: u ? text(u.shortName ?? u.name, u.nameAm) : nice(search.university),
    });
  }
  if (search.faculty) {
    const f = facets.faculties.find((x) => x.slug === search.faculty);
    chips.push({ key: "faculty", label: f ? text(f.name, f.nameAm) : nice(search.faculty) });
  }
  if (search.department) {
    const d = facets.departments.find((x) => x.slug === search.department);
    chips.push({ key: "department", label: d ? text(d.name, d.nameAm) : nice(search.department) });
  }
  if (search.course) {
    const c = facets.courses.find((x) => x.slug === search.course);
    chips.push({
      key: "course",
      label: c ? `${text(c.name, c.nameAm)}${c.code ? ` (${c.code})` : ""}` : nice(search.course),
    });
  }
  if (search.year) chips.push({ key: "year", label: yearLabel(search.year, lang) });
  if (search.semester)
    chips.push({ key: "semester", label: pickLabel(SEMESTER_LABELS[search.semester], lang) });
  if (search.type)
    chips.push({ key: "type", label: pickLabel(EXAM_TYPE_LABELS[search.type], lang) });
  if (search.language)
    chips.push({ key: "language", label: pickLabel(EXAM_LANGUAGE_LABELS[search.language], lang) });
  if (search.answers) chips.push({ key: "answers", label: t("exams.withAnswers") });
  if (search.format)
    chips.push({
      key: "format",
      label:
        search.format === "photos"
          ? t("exams.formatPhotos")
          : search.format === "text"
            ? t("exams.formatText")
            : t("exams.formatPdf"),
    });
  if (!chips.length) return null;

  const without = (key: keyof ExamSearch): ExamSearch => {
    const next: ExamSearch = { ...search, page: undefined, [key]: undefined };
    if (key === "faculty") {
      next.department = undefined;
      next.course = undefined;
    }
    if (key === "department") next.course = undefined;
    return next;
  };

  return (
    <ul className="flex flex-wrap items-center gap-2" aria-label={t("common.filters")}>
      {chips.map((c) => (
        <li key={c.key}>
          <AppLink
            keepScroll
            href={examHref(base, without(c.key))}
            aria-label={t("exams.removeFilter", { name: c.label })}
            className="group inline-flex max-w-[16rem] items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 py-1 pl-3 pr-2 text-xs font-semibold text-sky-800 transition hover:border-sky-400 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-200"
          >
            <span className="truncate">{c.label}</span>
            <X className="size-3.5 shrink-0 opacity-60 group-hover:opacity-100" />
          </AppLink>
        </li>
      ))}
      <li>
        <AppLink
          keepScroll
          href={base}
          className="text-xs font-semibold text-slate-500 hover:text-sky-700 hover:underline"
        >
          {t("common.clearFilters")}
        </AppLink>
      </li>
    </ul>
  );
}

/** The big search box on the Past Exam Center (course name or code, university, year…). */
export function ExamSearchBox({
  search,
  base = "/past-exams",
  placeholder,
  className,
}: {
  search: ExamSearch;
  base?: string;
  placeholder?: string;
  className?: string;
}) {
  const router = useRouter();
  const { t } = useLang();
  const [q, setQ] = useState(search.q ?? "");
  useEffect(() => setQ(search.q ?? ""), [search.q]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    router.history.push(examHref(base, { ...search, q: q.trim() || undefined, page: undefined }));
  };

  return (
    <form
      onSubmit={submit}
      role="search"
      className={cn(
        "flex w-full max-w-2xl items-center gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm focus-within:border-sky-400 focus-within:ring-2 focus-within:ring-sky-200 dark:border-slate-700 dark:bg-slate-900 dark:focus-within:ring-sky-900",
        className,
      )}
    >
      <SearchIcon className="ml-2.5 size-5 shrink-0 text-slate-400" aria-hidden="true" />
      <label htmlFor="exam-papers-search" className="sr-only">
        {t("exams.search")}
      </label>
      <input
        id="exam-papers-search"
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={placeholder ?? t("exams.search")}
        aria-label={t("exams.search")}
        maxLength={120}
        enterKeyHint="search"
        className="min-w-0 flex-1 bg-transparent py-2 text-sm outline-none placeholder:text-slate-400 dark:bg-transparent!"
      />
      <button
        type="submit"
        className="rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-sky-700"
      >
        {t("search.button")}
      </button>
    </form>
  );
}
