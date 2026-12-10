import type { EngagementCatalog, EngagementSeriesResponse } from "@/lib/types";

// Admin-only engagement analytics (/analytics/engagement/{catalog,series}),
// fetched through the /api/admin-engagement proxy route which attaches the
// signed-in user's Keycloak token.

async function getJson<T>(path: string, params?: URLSearchParams): Promise<T> {
  const query = params?.toString() ? `?${params}` : "";
  const res = await fetch(`/api/admin-engagement/${path}${query}`);
  if (!res.ok) throw new Error(`Engagement API ${res.status}`);
  return res.json() as Promise<T>;
}

/** Latest published engagement batch; admins only. */
export const engagementApi = {
  catalog: () => getJson<EngagementCatalog>("catalog"),
  /** One or more metric ids; at most one breakdown. */
  series: (metrics: string[], breakdown?: string) => {
    const params = new URLSearchParams({ metric: metrics.join(",") });
    if (breakdown) params.set("breakdown", breakdown);
    return getJson<EngagementSeriesResponse>("series", params);
  },
};
