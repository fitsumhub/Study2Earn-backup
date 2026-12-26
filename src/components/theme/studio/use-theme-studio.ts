/** Studio data and actions. Every change refreshes the studio, this tab and other open tabs. */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { toast } from "sonner";

import { getThemeStudioFn } from "@/lib/api/theme.functions";
import { errorMessage, unwrap } from "@/lib/api/client";
import type { ApiResult } from "@/lib/platform/constants";

import { announceThemeChange, PLATFORM_THEME_KEY } from "../ThemeProvider";

export const STUDIO_KEY = ["s2e", "theme-studio"] as const;

export function useThemeStudio(enabled: boolean) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const query = useQuery({
    queryKey: STUDIO_KEY,
    queryFn: async () => unwrap(getThemeStudioFn()),
    enabled,
    staleTime: 10_000,
    refetchInterval: 60_000,
    retry: false,
  });

  const refresh = useCallback(async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: STUDIO_KEY }),
      qc.invalidateQueries({ queryKey: PLATFORM_THEME_KEY }),
    ]);
    announceThemeChange();
  }, [qc]);

  /** Run a server action; shows its error, refreshes on success. Returns whether it worked. */
  const act = useCallback(
    async <T>(
      label: string,
      call: () => Promise<ApiResult<T>>,
      success?: string | ((data: T) => void),
    ): Promise<boolean> => {
      setBusy(label);
      try {
        const data = await unwrap(call());
        await refresh();
        if (typeof success === "function") success(data);
        else if (success) toast.success(success);
        return true;
      } catch (e) {
        toast.error(errorMessage(e));
        return false;
      } finally {
        setBusy(null);
      }
    },
    [refresh],
  );

  return { query, data: query.data, busy, act, refresh };
}

export type ThemeStudioApi = ReturnType<typeof useThemeStudio>;
