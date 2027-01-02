import { useEffect, useState } from "react";

import { unwrap } from "@/lib/api/client";
import { publicListPublishedExitProgramsFn } from "@/lib/api/exit-programs.functions";
import type { PublicExitProgram } from "@/server/services/exit-programs.server";

/**
 * Published DB-backed exit programs for students. Drafts and archived programs never reach
 * this list: the server filters to status = 'published'. A failed request shows nothing extra
 * rather than an error, so the built-in catalog always loads.
 */
export function usePublishedExitPrograms() {
  const [programs, setPrograms] = useState<PublicExitProgram[]>([]);

  useEffect(() => {
    let cancelled = false;
    unwrap(publicListPublishedExitProgramsFn())
      .then((rows) => {
        if (!cancelled) setPrograms(rows);
      })
      .catch(() => {
        if (!cancelled) setPrograms([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return { programs };
}
