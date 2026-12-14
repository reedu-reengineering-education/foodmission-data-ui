// Admin-only analytics batch review (/analytics/{source}/batches*), called
// through the /api/admin-batches proxy route which attaches the signed-in
// user's Keycloak token.
//
// Lifecycle: a generated batch starts in STAGING; an admin approves or
// rejects it, then publishes an approved batch (its data is then served:
// publicly for meal log and shopping list, to admins only for engagement).
// A published batch can later be superseded. Only STAGING and REJECTED
// batches can be deleted. Nightly batches go through the same review.
//
// Engagement batches are snapshots: each covers everything up to its last
// complete week, and publishing one supersedes the published one.

export const BATCH_SOURCES = ["meal-log", "shopping-list", "engagement"] as const;
export type BatchSource = (typeof BATCH_SOURCES)[number];

export const BATCH_SOURCE_LABELS: Record<BatchSource, string> = {
  "meal-log": "Meal Log",
  "shopping-list": "Shopping List",
  engagement: "Engagement",
};

/** Sources whose batches are full snapshots that replace each other on publish. */
export function isSnapshotSource(source: BatchSource) {
  return source === "engagement";
}

/** Sources whose published data only admins can read (not public). */
export function isAdminOnlySource(source: BatchSource) {
  return source === "engagement";
}

export const BATCH_STATUSES = [
  "STAGING",
  "APPROVED",
  "PUBLISHED",
  "REJECTED",
  "SUPERSEDED",
] as const;
export type BatchStatus = (typeof BATCH_STATUSES)[number];

export const BATCH_STATUS_LABELS: Record<BatchStatus, string> = {
  STAGING: "Staging",
  APPROVED: "Approved",
  PUBLISHED: "Published",
  REJECTED: "Rejected",
  SUPERSEDED: "Superseded",
};

export interface AnalyticsBatch {
  id: string;
  periodStart: string;
  periodEnd: string;
  status: BatchStatus;
  generatedAt: string;
  publishedAt: string | null;
  /** User id, or "system" for the nightly job. */
  publishedBy: string | null;
  rejectedAt: string | null;
  rejectedBy: string | null;
  rejectionReason: string | null;
  recordCount: number;
  /** `suppressedGroups` plus a `<slice>Rows` count per aggregated table. */
  metadata: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

export type BatchAction = "approve" | "publish" | "reject" | "supersede";

export class BatchApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(
  source: BatchSource,
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const res = await fetch(`/api/admin-batches/${source}/${path}`, {
    cache: "no-store",
    ...init,
  });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as { message?: string | string[] };
      if (body.message) {
        message = Array.isArray(body.message)
          ? body.message.join(", ")
          : body.message;
      }
    } catch {
      // keep the generic message
    }
    throw new BatchApiError(res.status, message);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export const batchesApi = {
  list(source: BatchSource) {
    return request<AnalyticsBatch[]>(source, "batches");
  },
  /** `periodStart` and `periodEnd` as YYYY-MM-DD; the end is exclusive. */
  generate(source: BatchSource, periodStart: string, periodEnd: string) {
    const search = new URLSearchParams({ periodStart, periodEnd });
    return request<{ batchId: string }>(source, `batches/generate?${search}`, {
      method: "POST",
    });
  },
  /** Aggregates yesterday into a staging batch, like the nightly job. */
  runDaily(source: BatchSource) {
    return request<{ batchId: string }>(source, "batches/run-daily", {
      method: "POST",
    });
  },
  transition(
    source: BatchSource,
    id: string,
    action: BatchAction,
    reason?: string,
  ) {
    return request<AnalyticsBatch>(source, `batches/${id}/${action}`, {
      method: "PATCH",
      ...(action === "reject"
        ? {
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ reason }),
          }
        : {}),
    });
  },
  remove(source: BatchSource, id: string) {
    return request<void>(source, `batches/${id}`, { method: "DELETE" });
  },
};

/** Whether two batch periods overlap (ends are exclusive). */
export function periodsOverlap(a: AnalyticsBatch, b: AnalyticsBatch) {
  return a.periodStart < b.periodEnd && b.periodStart < a.periodEnd;
}
