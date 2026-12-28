import { useQuery } from "@tanstack/react-query";

import { unwrap } from "@/lib/api/client";
import { modelCatalogFn } from "@/lib/api/money.functions";
import type { ModelCatalog } from "@/lib/model-exams";

/**
 * Model exam categories and papers from the server. Refreshed when the page is shown again, so a
 * paper finished in another tab shows up.
 */
export function useModelCatalog() {
  return useQuery<ModelCatalog>({
    queryKey: ["platform", "model-catalog"],
    queryFn: () => unwrap(modelCatalogFn()),
    staleTime: 30_000,
  });
}
