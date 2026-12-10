"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { OptionButtons } from "@/components/insight-ui";
import {
  BATCH_SOURCE_LABELS,
  BATCH_SOURCES,
  BATCH_STATUS_LABELS,
  BATCH_STATUSES,
  BatchApiError,
  batchesApi,
  isAdminOnlySource,
  isSnapshotSource,
  periodsOverlap,
  type AnalyticsBatch,
  type BatchAction,
  type BatchSource,
  type BatchStatus,
} from "@/lib/batches-api";

const PAGE_SIZE = 50;
const DAY_MS = 24 * 60 * 60 * 1000;

const STATUS_COLORS: Record<BatchStatus, string> = {
  STAGING: "var(--series-4)",
  APPROVED: "var(--series-1)",
  PUBLISHED: "var(--series-3)",
  REJECTED: "var(--destructive)",
  SUPERSEDED: "var(--series-other)",
};

const SOURCE_OPTIONS = BATCH_SOURCES.map((value) => ({
  value,
  label: BATCH_SOURCE_LABELS[value],
}));

type StatusFilter = BatchStatus | "ALL";

/** Statuses an admin can move forward in bulk, and the action for each. */
const BULK_ACTIONS = { STAGING: "approve", APPROVED: "publish" } as const;
type BulkAction = (typeof BULK_ACTIONS)[keyof typeof BULK_ACTIONS];

function isSelectable(batch: AnalyticsBatch) {
  return batch.status in BULK_ACTIONS;
}

type Pending =
  | { id: string; kind: BatchAction | "delete" }
  | { id: string; kind: "details" };

type Loaded =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ok"; batches: AnalyticsBatch[] };

// ── Formatting ────────────────────────────────────────────

const dateFmt = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const dateTimeFmt = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** Periods end exclusively at midnight UTC; show the last covered day. */
function formatPeriod(batch: AnalyticsBatch) {
  const start = new Date(batch.periodStart);
  const end = new Date(batch.periodEnd);
  const midnight =
    end.getUTCHours() === 0 &&
    end.getUTCMinutes() === 0 &&
    end.getUTCSeconds() === 0;
  const last = midnight ? new Date(end.getTime() - DAY_MS) : end;
  if (last.getTime() <= start.getTime()) return dateFmt.format(start);
  return `${dateFmt.format(start)} – ${dateFmt.format(last)}`;
}

function formatDateTime(value: string | null) {
  return value ? dateTimeFmt.format(new Date(value)) : "—";
}

function formatActor(id: string | null) {
  if (!id) return "unknown";
  if (id === "system") return "nightly job";
  return `admin ${id.slice(0, 8)}`;
}

/** `dailyNutritionRows` → "Daily nutrition". */
function sliceLabel(key: string) {
  const words = key
    .replace(/Rows$/, "")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function isoDay(date: Date) {
  return date.toISOString().slice(0, 10);
}

function addDays(day: string, days: number) {
  return isoDay(
    new Date(new Date(`${day}T00:00:00Z`).getTime() + days * DAY_MS),
  );
}

// ── Pieces ────────────────────────────────────────────────

function StatusBadge({ status }: { status: BatchStatus }) {
  return (
    <Badge variant="outline" className="gap-1.5">
      <span
        aria-hidden
        className="size-2 rounded-full"
        style={{ background: STATUS_COLORS[status] }}
      />
      {BATCH_STATUS_LABELS[status]}
    </Badge>
  );
}

function Decision({ batch }: { batch: AnalyticsBatch }) {
  if (batch.status === "REJECTED") {
    return (
      <div className="grid gap-0.5">
        <span>
          {formatDateTime(batch.rejectedAt)} by {formatActor(batch.rejectedBy)}
        </span>
        {batch.rejectionReason && (
          <span className="text-muted-foreground line-clamp-2">
            “{batch.rejectionReason}”
          </span>
        )}
      </div>
    );
  }
  if (batch.publishedAt) {
    return (
      <span>
        Published {formatDateTime(batch.publishedAt)} by{" "}
        {formatActor(batch.publishedBy)}
      </span>
    );
  }
  return <span className="text-muted-foreground">Awaiting review</span>;
}

function BatchDetails({ batch }: { batch: AnalyticsBatch }) {
  const meta = batch.metadata ?? {};
  const slices = Object.entries(meta).filter(
    ([key, value]) => key.endsWith("Rows") && typeof value === "number",
  ) as [string, number][];
  const suppressed =
    typeof meta.suppressedGroups === "number" ? meta.suppressedGroups : null;

  return (
    <div className="grid gap-3 text-sm">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt className="text-muted-foreground">Batch ID</dt>
        <dd className="font-mono text-xs break-all">{batch.id}</dd>
        <dt className="text-muted-foreground">Period (UTC)</dt>
        <dd>
          {batch.periodStart.slice(0, 10)} to {batch.periodEnd.slice(0, 10)}{" "}
          <span className="text-muted-foreground">(end exclusive)</span>
        </dd>
        <dt className="text-muted-foreground">Generated</dt>
        <dd>{formatDateTime(batch.generatedAt)}</dd>
        {suppressed !== null && (
          <>
            <dt className="text-muted-foreground">Suppressed groups</dt>
            <dd>
              {suppressed.toLocaleString()}{" "}
              <span className="text-muted-foreground">
                (below the k-anonymity threshold)
              </span>
            </dd>
          </>
        )}
      </dl>
      {slices.length > 0 && (
        <div>
          <p className="mb-1 text-muted-foreground">
            Aggregated rows per table
          </p>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-x-6 gap-y-1">
            {slices.map(([key, value]) => (
              <div key={key} className="flex justify-between gap-3">
                <span>{sliceLabel(key)}</span>
                <span className="tabular-nums">{value.toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Who sees published data, for the confirmation texts. */
const PUBLISHED_TO = {
  public: {
    publish: "Publish this batch? Its data becomes publicly available.",
    supersede:
      "Mark this batch as superseded? Its data is no longer served publicly.",
    bulkPublish: "Their data becomes publicly available.",
  },
  admins: {
    publish:
      "Publish this batch? Its data is shown on the engagement pages, which only admins can open.",
    supersede:
      "Mark this batch as superseded? Its data is no longer shown on the engagement pages.",
    bulkPublish:
      "Their data is shown on the engagement pages, which only admins can open.",
  },
};

const CONFIRM_COPY: Record<
  BatchAction | "delete",
  { label: string; text: string; variant: "default" | "destructive" }
> = {
  approve: {
    label: "Approve",
    text: "Approve this batch? It can then be published.",
    variant: "default",
  },
  publish: {
    label: "Publish",
    text: PUBLISHED_TO.public.publish,
    variant: "default",
  },
  reject: {
    label: "Reject",
    text: "Reject this batch. Give a reason so others know what was wrong.",
    variant: "destructive",
  },
  supersede: {
    label: "Supersede",
    text: PUBLISHED_TO.public.supersede,
    variant: "destructive",
  },
  delete: {
    label: "Delete",
    text: "Delete this batch and all its aggregated data? This cannot be undone.",
    variant: "destructive",
  },
};

function ConfirmPanel({
  kind,
  overlapping,
  replacesPublished,
  adminOnly,
  busy,
  onConfirm,
  onCancel,
}: {
  kind: BatchAction | "delete";
  overlapping: number;
  /** Snapshot source: publishing supersedes the published batch. */
  replacesPublished: boolean;
  /** Published data is for admins only, not public. */
  adminOnly: boolean;
  busy: boolean;
  onConfirm: (reason?: string) => void;
  onCancel: () => void;
}) {
  const [reason, setReason] = useState("");
  const copy = CONFIRM_COPY[kind];
  const audience = PUBLISHED_TO[adminOnly ? "admins" : "public"];
  const text =
    kind === "publish" || kind === "supersede" ? audience[kind] : copy.text;
  const needsReason = kind === "reject";

  return (
    <form
      className="grid gap-3 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        onConfirm(needsReason ? reason.trim() : undefined);
      }}
    >
      <p>{text}</p>
      {kind === "publish" && replacesPublished && (
        <p className="text-muted-foreground">
          This batch is a full snapshot. Publishing it supersedes the currently
          published snapshot, so the pages switch to this one.
        </p>
      )}
      {kind === "publish" && overlapping > 0 && (
        <p className="text-muted-foreground">
          {overlapping} published batch{overlapping === 1 ? "" : "es"} cover
          {overlapping === 1 ? "s" : ""} part of this period. Publishing does
          not supersede {overlapping === 1 ? "it" : "them"}; supersede{" "}
          {overlapping === 1 ? "it" : "them"} afterwards to avoid double
          counting.
        </p>
      )}
      {needsReason && (
        <div className="grid max-w-xl gap-1.5">
          <Label htmlFor="reject-reason">Reason</Label>
          <Input
            id="reject-reason"
            autoFocus
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Aggregation ran before the import finished"
          />
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          size="sm"
          variant={copy.variant}
          disabled={busy || (needsReason && reason.trim() === "")}
        >
          {busy ? "Working…" : copy.label}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={onCancel}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}

function RowActions({
  batch,
  disabled,
  onPick,
}: {
  batch: AnalyticsBatch;
  disabled: boolean;
  onPick: (kind: BatchAction | "delete") => void;
}) {
  const actions: { kind: BatchAction | "delete"; primary?: boolean }[] = {
    STAGING: [
      { kind: "approve" as const, primary: true },
      { kind: "reject" as const },
      { kind: "delete" as const },
    ],
    APPROVED: [{ kind: "publish" as const, primary: true }],
    PUBLISHED: [{ kind: "supersede" as const }],
    REJECTED: [{ kind: "delete" as const }],
    SUPERSEDED: [],
  }[batch.status];

  return (
    <div className="flex flex-wrap justify-end gap-1">
      {actions.map(({ kind, primary }) => (
        <Button
          key={kind}
          size="xs"
          variant={primary ? "default" : "outline"}
          disabled={disabled}
          onClick={() => onPick(kind)}
        >
          {CONFIRM_COPY[kind].label}
        </Button>
      ))}
    </div>
  );
}

function GenerateCard({
  source,
  onDone,
}: {
  source: BatchSource;
  onDone: (message: string) => void;
}) {
  const snapshot = isSnapshotSource(source);
  const yesterday = isoDay(new Date(Date.now() - DAY_MS));
  // A snapshot covers many weeks; a regular batch one week.
  const [from, setFrom] = useState(
    addDays(yesterday, snapshot ? -7 * 26 + 1 : -6),
  );
  const [to, setTo] = useState(yesterday);
  const [busy, setBusy] = useState<"generate" | "daily" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const invalid = !from || !to || to < from;

  async function run(kind: "generate" | "daily") {
    setBusy(kind);
    setError(null);
    try {
      if (kind === "generate") {
        await batchesApi.generate(source, from, addDays(to, 1));
        onDone("Batch generated. Review it below.");
      } else {
        await batchesApi.runDaily(source);
        onDone(
          snapshot
            ? "Daily job ran: weekly facts refreshed, and a snapshot of the last complete week staged (or it already existed). Review it below."
            : "Batch for yesterday generated. Review it below.",
        );
      }
    } catch (e) {
      setError(e instanceof BatchApiError ? e.message : "Request failed.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Generate a batch</CardTitle>
        <CardDescription>
          {snapshot ? (
            <>
              Builds a snapshot of the last complete week (Monday to Sunday,
              UTC) that ends by the last day, covering weeks from the first
              day, and stages it for review. The per-user weekly facts for the
              range are rebuilt first, so this also backfills. The nightly job
              stages a snapshot once a week has closed.
            </>
          ) : (
            <>
              Aggregates {BATCH_SOURCE_LABELS[source].toLowerCase()} data for a
              period into a new staging batch for review. Dates are UTC days.
              The nightly job does the same for the previous day.
            </>
          )}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!invalid) run("generate");
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="batch-from">First day</Label>
            <Input
              id="batch-from"
              type="date"
              value={from}
              max={to || undefined}
              onChange={(e) => setFrom(e.target.value)}
              className="w-44"
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="batch-to">Last day</Label>
            <Input
              id="batch-to"
              type="date"
              value={to}
              min={from || undefined}
              onChange={(e) => setTo(e.target.value)}
              className="w-44"
            />
          </div>
          <Button type="submit" disabled={invalid || busy !== null}>
            {busy === "generate" ? "Generating…" : "Generate"}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={busy !== null}
            onClick={() => run("daily")}
          >
            {busy === "daily" ? "Running…" : "Run daily job"}
          </Button>
        </form>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function BulkBar({
  selected,
  batches,
  snapshot,
  adminOnly,
  progress,
  onRun,
  onClear,
}: {
  selected: AnalyticsBatch[];
  batches: AnalyticsBatch[];
  /** Snapshot source: each publish supersedes the previous one. */
  snapshot: boolean;
  /** Published data is for admins only, not public. */
  adminOnly: boolean;
  progress: { action: BulkAction; done: number; total: number } | null;
  onRun: (action: BulkAction, targets: AnalyticsBatch[]) => void;
  onClear: () => void;
}) {
  const [confirming, setConfirming] = useState<BulkAction | null>(null);
  const staging = selected.filter((b) => b.status === "STAGING");
  const approved = selected.filter((b) => b.status === "APPROVED");
  const targets = confirming === "approve" ? staging : approved;

  // Publishing never supersedes, so overlapping periods are counted twice.
  // Snapshot batches replace each other instead.
  const overlapping =
    confirming === "publish" && !snapshot
      ? approved.filter((b) =>
          batches.some(
            (other) =>
              other.id !== b.id &&
              (other.status === "PUBLISHED" ||
                approved.some((a) => a.id === other.id)) &&
              periodsOverlap(other, b),
          ),
        ).length
      : 0;

  if (progress) {
    return (
      <div role="status" className="rounded-md border p-3 text-sm">
        {progress.action === "approve" ? "Approving" : "Publishing"}{" "}
        {progress.done} of {progress.total}…
      </div>
    );
  }

  return (
    <div className="grid gap-3 rounded-md border p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-auto">
          {selected.length} selected
          {staging.length > 0 &&
            approved.length > 0 &&
            ` (${staging.length} staging, ${approved.length} approved)`}
        </span>
        <Button
          size="xs"
          disabled={staging.length === 0}
          onClick={() => setConfirming("approve")}
        >
          Approve {staging.length > 0 ? staging.length : ""}
        </Button>
        <Button
          size="xs"
          disabled={approved.length === 0}
          onClick={() => setConfirming("publish")}
        >
          Publish {approved.length > 0 ? approved.length : ""}
        </Button>
        <Button size="xs" variant="outline" onClick={onClear}>
          Clear
        </Button>
      </div>
      {confirming && targets.length > 0 && (
        <div className="grid gap-3 border-t pt-3">
          <p>
            {confirming === "approve"
              ? `Approve ${targets.length} staging batch${targets.length === 1 ? "" : "es"}? They can then be published.`
              : `Publish ${targets.length} approved batch${targets.length === 1 ? "" : "es"}? ${PUBLISHED_TO[adminOnly ? "admins" : "public"].bulkPublish}`}
          </p>
          {overlapping > 0 && (
            <p className="text-destructive">
              {overlapping} of them cover days that another published or
              selected batch also covers. Publishing does not supersede, so
              those days would be counted twice.
            </p>
          )}
          {snapshot && confirming === "publish" && targets.length > 1 && (
            <p className="text-destructive">
              These batches are full snapshots and each publish supersedes the
              previous one, so only the last one published stays published.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              onClick={() => {
                onRun(confirming, targets);
                setConfirming(null);
              }}
            >
              {confirming === "approve" ? "Approve" : "Publish"}{" "}
              {targets.length}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setConfirming(null)}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────

export function BatchesContent() {
  const [source, setSource] = useState<BatchSource>("meal-log");
  const [filter, setFilter] = useState<StatusFilter>("ALL");
  const [loaded, setLoaded] = useState<Loaded>({ status: "loading" });
  const [reloadKey, setReloadKey] = useState(0);
  const [pending, setPending] = useState<Pending | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    tone: "info" | "error";
    text: string;
  } | null>(null);
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkProgress, setBulkProgress] = useState<{
    action: BulkAction;
    done: number;
    total: number;
  } | null>(null);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let cancelled = false;
    setLoaded({ status: "loading" });
    batchesApi
      .list(source)
      .then((batches) => {
        if (!cancelled) setLoaded({ status: "ok", batches });
      })
      .catch((e) => {
        if (cancelled) return;
        setLoaded({
          status: "error",
          message:
            e instanceof BatchApiError && e.status === 403
              ? "Only available to admins."
              : "Could not load batches.",
        });
      });
    return () => {
      cancelled = true;
    };
  }, [source, reloadKey]);

  const batches = useMemo(
    () => (loaded.status === "ok" ? loaded.batches : []),
    [loaded],
  );

  const counts = useMemo(() => {
    const c = Object.fromEntries(BATCH_STATUSES.map((s) => [s, 0])) as Record<
      BatchStatus,
      number
    >;
    for (const b of batches) c[b.status] += 1;
    return c;
  }, [batches]);

  const filtered =
    filter === "ALL" ? batches : batches.filter((b) => b.status === filter);

  const selected = batches.filter(
    (b) => selectedIds.has(b.id) && isSelectable(b),
  );
  const selectableInView = filtered.filter(isSelectable);
  const allInViewSelected =
    selectableInView.length > 0 &&
    selectableInView.every((b) => selectedIds.has(b.id));
  const busy = busyId !== null || bulkProgress !== null;

  function toggleSelected(id: string, on: boolean) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function toggleAllInView(on: boolean) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const b of selectableInView) {
        if (on) next.add(b.id);
        else next.delete(b.id);
      }
      return next;
    });
  }

  async function runBulk(action: BulkAction, targets: AnalyticsBatch[]) {
    setNotice(null);
    setPending(null);
    const failures: string[] = [];
    for (const [i, batch] of targets.entries()) {
      setBulkProgress({ action, done: i, total: targets.length });
      try {
        await batchesApi.transition(source, batch.id, action);
      } catch (e) {
        failures.push(
          `${formatPeriod(batch)}: ${
            e instanceof BatchApiError ? e.message : "request failed"
          }`,
        );
      }
    }
    setBulkProgress(null);
    setSelectedIds(new Set());
    const done = targets.length - failures.length;
    const verb = action === "approve" ? "Approved" : "Published";
    setNotice(
      failures.length === 0
        ? {
            tone: "info",
            text: `${verb} ${done} batch${done === 1 ? "" : "es"}.`,
          }
        : {
            tone: "error",
            text: `${verb} ${done} of ${targets.length}. Failed: ${failures.join("; ")}`,
          },
    );
    reload();
  }

  const filterOptions = [
    { value: "ALL" as const, label: `All (${batches.length})` },
    ...BATCH_STATUSES.map((s) => ({
      value: s,
      label: `${BATCH_STATUS_LABELS[s]} (${counts[s]})`,
    })),
  ];

  function changeSource(next: BatchSource) {
    setSource(next);
    setPending(null);
    setNotice(null);
    setVisible(PAGE_SIZE);
    setSelectedIds(new Set());
  }

  async function confirm(
    batch: AnalyticsBatch,
    kind: BatchAction | "delete",
    reason?: string,
  ) {
    setBusyId(batch.id);
    setNotice(null);
    try {
      if (kind === "delete") {
        await batchesApi.remove(source, batch.id);
      } else {
        await batchesApi.transition(source, batch.id, kind, reason);
      }
      setNotice({
        tone: "info",
        text: `${formatPeriod(batch)}: ${
          {
            approve: "approved",
            publish: "published",
            reject: "rejected",
            supersede: "superseded",
            delete: "deleted",
          }[kind]
        }.`,
      });
      setPending(null);
      reload();
    } catch (e) {
      setNotice({
        tone: "error",
        text: e instanceof BatchApiError ? e.message : "Request failed.",
      });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 pt-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <OptionButtons
          label="Data source"
          options={SOURCE_OPTIONS}
          value={source}
          onChange={changeSource}
        />
        <Button
          size="sm"
          variant="outline"
          onClick={reload}
          disabled={loaded.status === "loading"}
        >
          <RefreshCw />
          Refresh
        </Button>
      </div>

      <GenerateCard
        key={source}
        source={source}
        onDone={(text) => {
          setNotice({ tone: "info", text });
          setFilter("ALL");
          reload();
        }}
      />

      <Card>
        <CardHeader className="flex flex-col gap-3">
          <div className="grid gap-1.5">
            <CardTitle>{BATCH_SOURCE_LABELS[source]} batches</CardTitle>
            <CardDescription>
              Every batch, including the nightly one, starts in staging and
              stays private until an admin approves and publishes it.{" "}
              {isAdminOnlySource(source)
                ? "Published batches feed the engagement pages, which only admins can open."
                : "Published batches feed the public dashboards."}
            </CardDescription>
          </div>
          <OptionButtons
            label="Filter by status"
            options={filterOptions}
            value={filter}
            onChange={(v) => {
              setFilter(v);
              setVisible(PAGE_SIZE);
            }}
          />
        </CardHeader>
        <CardContent className="grid gap-3">
          {notice && (
            <p
              role={notice.tone === "error" ? "alert" : "status"}
              className={
                notice.tone === "error"
                  ? "text-sm text-destructive"
                  : "text-sm text-muted-foreground"
              }
            >
              {notice.text}
            </p>
          )}

          {selected.length > 0 && (
            <BulkBar
              selected={selected}
              batches={batches}
              snapshot={isSnapshotSource(source)}
              adminOnly={isAdminOnlySource(source)}
              progress={bulkProgress}
              onRun={runBulk}
              onClear={() => setSelectedIds(new Set())}
            />
          )}

          {loaded.status === "loading" && <Skeleton className="h-64 w-full" />}
          {loaded.status === "error" && (
            <p className="py-12 text-center text-sm text-muted-foreground">
              {loaded.message}
            </p>
          )}
          {loaded.status === "ok" && filtered.length === 0 && (
            <p className="py-12 text-center text-sm text-muted-foreground">
              {filter === "ALL"
                ? "No batches yet."
                : `No ${BATCH_STATUS_LABELS[filter].toLowerCase()} batches.`}
            </p>
          )}

          {loaded.status === "ok" && filtered.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-muted-foreground">
                  <tr className="border-b">
                    <th className="w-8 py-2 text-left">
                      <Checkbox
                        aria-label="Select all batches awaiting review"
                        checked={allInViewSelected}
                        disabled={selectableInView.length === 0 || busy}
                        onCheckedChange={(v) => toggleAllInView(v === true)}
                      />
                    </th>
                    <th className="w-8" />
                    <th className="py-2 pr-3 text-left font-medium">Period</th>
                    <th className="py-2 pr-3 text-left font-medium">Status</th>
                    <th className="py-2 pr-3 text-right font-medium">
                      Records
                    </th>
                    <th className="py-2 pr-3 text-left font-medium">
                      Generated
                    </th>
                    <th className="py-2 pr-3 text-left font-medium">
                      Decision
                    </th>
                    <th className="py-2 text-right font-medium">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.slice(0, visible).map((batch) => {
                    const open = pending?.id === batch.id;
                    const overlapping =
                      pending?.id === batch.id && pending.kind === "publish"
                        ? batches.filter(
                            (b) =>
                              b.id !== batch.id &&
                              b.status === "PUBLISHED" &&
                              periodsOverlap(b, batch),
                          ).length
                        : 0;
                    return (
                      <Fragment key={batch.id}>
                        <tr
                          className={
                            open ? "bg-muted/40" : "border-b last:border-0"
                          }
                        >
                          <td className="py-2 align-top">
                            {isSelectable(batch) && (
                              <Checkbox
                                className="mt-1"
                                aria-label={`Select ${formatPeriod(batch)}`}
                                checked={selectedIds.has(batch.id)}
                                disabled={busy}
                                onCheckedChange={(v) =>
                                  toggleSelected(batch.id, v === true)
                                }
                              />
                            )}
                          </td>
                          <td className="py-2 align-top">
                            <Button
                              size="icon-xs"
                              variant="ghost"
                              aria-expanded={
                                open && pending?.kind === "details"
                              }
                              aria-label="Show batch details"
                              onClick={() =>
                                setPending(
                                  open && pending?.kind === "details"
                                    ? null
                                    : { id: batch.id, kind: "details" },
                                )
                              }
                            >
                              {open && pending?.kind === "details" ? (
                                <ChevronDown />
                              ) : (
                                <ChevronRight />
                              )}
                            </Button>
                          </td>
                          <td className="py-2 pr-3 align-top whitespace-nowrap">
                            {formatPeriod(batch)}
                          </td>
                          <td className="py-2 pr-3 align-top">
                            <StatusBadge status={batch.status} />
                          </td>
                          <td className="py-2 pr-3 text-right align-top tabular-nums">
                            {batch.recordCount.toLocaleString()}
                          </td>
                          <td className="py-2 pr-3 align-top whitespace-nowrap">
                            {formatDateTime(batch.generatedAt)}
                          </td>
                          <td className="min-w-48 py-2 pr-3 align-top">
                            <Decision batch={batch} />
                          </td>
                          <td className="py-2 align-top">
                            <RowActions
                              batch={batch}
                              disabled={busy}
                              onPick={(kind) =>
                                setPending({ id: batch.id, kind })
                              }
                            />
                          </td>
                        </tr>
                        {open && (
                          <tr className="border-b bg-muted/40">
                            <td colSpan={2} />
                            <td colSpan={6} className="pt-1 pr-3 pb-4">
                              {pending.kind === "details" ? (
                                <BatchDetails batch={batch} />
                              ) : (
                                <ConfirmPanel
                                  key={pending.kind}
                                  kind={pending.kind}
                                  overlapping={
                                    isSnapshotSource(source) ? 0 : overlapping
                                  }
                                  replacesPublished={isSnapshotSource(source)}
                                  adminOnly={isAdminOnlySource(source)}
                                  busy={busyId === batch.id}
                                  onCancel={() => setPending(null)}
                                  onConfirm={(reason) =>
                                    confirm(
                                      batch,
                                      pending.kind as BatchAction | "delete",
                                      reason,
                                    )
                                  }
                                />
                              )}
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {loaded.status === "ok" && filtered.length > visible && (
            <div className="flex justify-center">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setVisible((v) => v + PAGE_SIZE)}
              >
                Show more ({filtered.length - visible} left)
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
