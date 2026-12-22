/** Where the blog and past-exam screens live inside /admin: `?section=…&item=…` plus list filters. */
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useCallback } from "react";

export type StudioSection = "blog" | "pastExams";

export const studioHref = (section: StudioSection, item?: string) =>
  `/admin?section=${section}${item ? `&item=${item}` : ""}`;

export function useStudioSearch(): Record<string, unknown> {
  return useRouterState({ select: (s) => s.location.search }) as Record<string, unknown>;
}

/** Change the address inside one admin section. */
export function useStudioGo(section: StudioSection) {
  const navigate = useNavigate();
  // Writers who can't open the admin use the same article editor on /blog/write.
  const writing = useRouterState({ select: (s) => s.location.pathname === "/blog/write" });
  return useCallback(
    (search: object, replace = false) =>
      navigate(
        writing
          ? { to: "/blog/write", search: search as never, replace }
          : { to: "/admin", search: { ...search, section } as never, replace },
      ),
    [navigate, section, writing],
  );
}

let leaveGuard: (() => boolean) | null = null;
/** The article editor registers here so the admin sidebar can't silently drop unsaved writing. */
export const setLeaveGuard = (guard: typeof leaveGuard) => {
  leaveGuard = guard;
};
export const mayLeaveStudio = () => leaveGuard?.() ?? true;
