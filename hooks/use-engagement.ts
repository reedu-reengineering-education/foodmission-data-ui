"use client";

import { useEffect, useState } from "react";
import { engagementApi } from "@/lib/analytics-api";
import type { EngagementCatalog, EngagementSeriesResponse } from "@/lib/types";

export type Loadable<T> =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ok"; data: T };

/** Loads `load()` whenever `key` changes; stale responses are dropped. */
function useLoad<T>(key: string, load: () => Promise<T>): Loadable<T> {
  const [state, setState] = useState<{ key: string; value: Loadable<T> }>();

  useEffect(() => {
    let cancelled = false;
    load()
      .then((data) => {
        if (!cancelled) setState({ key, value: { status: "ok", data } });
      })
      .catch((e) => {
        if (cancelled) return;
        console.error(`Failed to load ${key}`, e);
        setState({ key, value: { status: "error" } });
      });
    return () => {
      cancelled = true;
    };
    // `key` identifies the request; `load` is a new closure every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return state?.key === key ? state.value : { status: "loading" };
}

let catalogRequest: Promise<EngagementCatalog> | null = null;

/** Fetched once per page load; retried on the next call after a failure. */
function fetchCatalog() {
  catalogRequest ??= engagementApi.catalog().catch((e) => {
    catalogRequest = null;
    throw e;
  });
  return catalogRequest;
}

export function useEngagementCatalog() {
  return useLoad("engagement-catalog", fetchCatalog);
}

export function useEngagementSeries(
  metrics: string[],
  breakdown?: string,
): Loadable<EngagementSeriesResponse> {
  const key = `engagement:${metrics.join(",")}:${breakdown ?? ""}`;
  return useLoad(key, () => engagementApi.series(metrics, breakdown));
}
