"use client";

import { useState, type ReactNode } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { NoDataCard } from "@/components/ui/no-data-card";
import {
  EmptyState,
  InsightCard,
  OptionButtons,
  SERIES_COLORS,
  VIEW_OPTIONS,
  type View,
} from "@/components/insight-ui";
import {
  useEngagementCatalog,
  useEngagementSeries,
  type Loadable,
} from "@/hooks/use-engagement";
import type {
  EngagementCatalog,
  EngagementMetric,
  EngagementRow,
  EngagementUnit,
  EngagementXAxis,
} from "@/lib/types";

/** Bucket the API uses for users that never filled in a property. */
const UNKNOWN = "unknown";
const NONE = "";
/** Lines/bars per chart; the table view always has every row. */
const MAX_KEYS = SERIES_COLORS.length;

// ── Labels and formatting ─────────────────────────────────

function displayName(type: "region" | "language", code: string) {
  try {
    return new Intl.DisplayNames(["en"], { type }).of(code) ?? code;
  } catch {
    return code;
  }
}

export function breakdownValueLabel(
  catalog: EngagementCatalog,
  key: string,
  value: string,
) {
  if (value === UNKNOWN) return "Not specified";
  if (key === "country") return displayName("region", value);
  if (key === "language") return displayName("language", value);
  return (
    catalog.breakdowns
      .find((b) => b.key === key)
      ?.values.find((v) => v.value === value)?.label ?? value
  );
}

function seriesLabel(
  catalog: EngagementCatalog,
  metric: EngagementMetric,
  code: string,
) {
  if (!metric.series || code === "") return metric.title;
  if (metric.series === "cohort") {
    return new Date(`${code}-01T00:00:00Z`).toLocaleDateString("en", {
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  }
  return catalog.labels[metric.series]?.[code] ?? code;
}

function xLabel(axis: EngagementXAxis, x: string) {
  switch (axis) {
    case "CALENDAR_WEEK":
      return new Date(`${x}T00:00:00Z`).toLocaleDateString("en", {
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      });
    case "WEEKS_SINCE_REG":
      return `Week ${x}`;
    case "WEEKS_FROM_FIRST_COMPLETION":
      return Number(x) > 0 ? `+${x}` : x;
    default:
      return x;
  }
}

const X_AXIS_TITLES: Record<EngagementXAxis, string> = {
  CALENDAR_WEEK: "Week",
  WEEKS_SINCE_REG: "Weeks since registration",
  WEEKS_FROM_FIRST_COMPLETION: "Weeks from first completion",
  CONTENT_BUCKET: "Items completed",
};

/** `x` as shown: a catalog label when the metric's x values are codes. */
function pointLabel(
  catalog: EngagementCatalog,
  metric: EngagementMetric,
  x: string,
) {
  const named = metric.xLabels ? catalog.labels[metric.xLabels]?.[x] : undefined;
  return named ?? xLabel(metric.xAxis, x);
}

function xTitle(metric: EngagementMetric) {
  return metric.xTitle ?? X_AXIS_TITLES[metric.xAxis];
}

export function formatValue(unit: EngagementUnit, value: number | null) {
  if (value === null) return "–";
  if (unit === "share") return `${(value * 100).toFixed(1)}%`;
  if (unit === "perUser") return value.toFixed(2);
  return Math.round(value).toLocaleString("en");
}

function axisTick(unit: EngagementUnit) {
  return (value: number) =>
    unit === "share"
      ? `${Math.round(value * 100)}%`
      : unit === "perUser"
        ? String(Number(value.toPrecision(Math.abs(value) < 1 ? 2 : 3)))
        : value.toLocaleString("en");
}

// ── Page frame ────────────────────────────────────────────

/**
 * Loads the catalog, shows which snapshot the page reads and the single
 * breakdown selector, then renders the page body for that breakdown.
 */
export function EngagementPage({
  intro,
  children,
}: {
  intro?: ReactNode;
  children: (catalog: EngagementCatalog, breakdown: string) => ReactNode;
}) {
  const result = useEngagementCatalog();
  // `?split=<breakdown>` keeps the split in shareable links. Read lazily:
  // the first render (server and client) is the loading state either way.
  const [breakdown, setBreakdownState] = useState(() =>
    typeof window === "undefined"
      ? NONE
      : (new URLSearchParams(window.location.search).get("split") ?? NONE),
  );
  const setBreakdown = (value: string) => {
    setBreakdownState(value);
    const url = new URL(window.location.href);
    if (value) url.searchParams.set("split", value);
    else url.searchParams.delete("split");
    window.history.replaceState(null, "", url);
  };

  if (result.status === "loading") {
    return (
      <div className="grid gap-4 p-4 pt-0">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }
  if (result.status === "error") {
    return (
      <div className="p-4 pt-0">
        <NoDataCard message="Could not load engagement analytics." />
      </div>
    );
  }

  const catalog = result.data;
  if (!catalog.batch) {
    return (
      <div className="p-4 pt-0">
        <NoDataCard message="No engagement data has been published yet." />
      </div>
    );
  }

  const options = [
    { value: NONE, label: "Everyone" },
    ...catalog.breakdowns
      .filter((b) => b.values.length > 0)
      .map((b) => ({ value: b.key, label: b.label })),
  ];
  const split = options.some((o) => o.value === breakdown) ? breakdown : NONE;
  const asOf = new Date(`${catalog.batch.asOfWeek}T00:00:00Z`);
  const asOfEnd = new Date(asOf.getTime() + 6 * 24 * 60 * 60 * 1000);
  const fmt = (d: Date) =>
    d.toLocaleDateString("en", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 pt-0">
      <Card>
        <CardContent className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="grid gap-1 text-sm">
            <p>
              Data up to the week of {fmt(asOf)} – {fmt(asOfEnd)}
              {catalog.batch.publishedAt &&
                `, published ${fmt(new Date(catalog.batch.publishedAt))}`}
              .
            </p>
            <p className="text-muted-foreground">
              Every value represents at least {catalog.minGroupSize} users;
              smaller groups are not published.
            </p>
          </div>
          <div className="grid gap-1.5">
            <span className="text-xs text-muted-foreground">Split by</span>
            <OptionButtons
              label="Split by"
              options={options}
              value={split}
              onChange={setBreakdown}
            />
          </div>
        </CardContent>
      </Card>
      {intro}
      {children(catalog, split)}
    </div>
  );
}

/** Correlation caveat shown on pages that relate content to behaviour. */
export function CorrelationNote() {
  return (
    <Card className="border-dashed">
      <CardContent className="text-sm text-muted-foreground">
        These views show associations, not effects. Users choose how much
        content they complete, and users who are more engaged tend to do more
        of everything. The event study (behaviour around a user&apos;s first
        completion) is the closest the data gets to a before/after comparison.
      </CardContent>
    </Card>
  );
}

// ── Metric card ───────────────────────────────────────────

export type ChartKind = "line" | "area" | "bar" | "stackedBar";

interface ChartKey {
  /** CSS-safe key for the chart config. */
  id: string;
  /** Series or breakdown value it shows. */
  value: string;
  label: string;
}

function ordered(values: string[], order?: string[]) {
  const unique = [...new Set(values)];
  if (!order) return unique.sort();
  return unique.sort((a, b) => {
    const ia = order.indexOf(a);
    const ib = order.indexOf(b);
    return (ia === -1 ? order.length : ia) - (ib === -1 ? order.length : ib);
  });
}

/**
 * One or more metrics (picked with buttons) as a chart or table.
 *
 * Without a breakdown the chart has one line per series (content type,
 * cohort, bucket …). With a breakdown it has one line per group for one
 * series at a time, picked with buttons.
 */
export function MetricCard({
  catalog,
  breakdown,
  metrics,
  title,
  description,
  chart = "line",
  referenceX,
  latestSeries,
  className,
  height = 280,
}: {
  catalog: EngagementCatalog;
  breakdown: string;
  /** Metric ids; with more than one, buttons pick which is shown. */
  metrics: string[];
  title?: string;
  description?: string;
  chart?: ChartKind;
  /** Draws a reference line at this x (e.g. "0" in the event study). */
  referenceX?: string;
  /** Show the last N series only (e.g. the latest cohorts). */
  latestSeries?: number;
  className?: string;
  height?: number;
}) {
  const [metricId, setMetricId] = useState(metrics[0]);
  const [view, setView] = useState<View>("chart");
  const [pickedSeries, setPickedSeries] = useState<string | null>(null);
  const metric = catalog.metrics.find((m) => m.id === metricId);
  const result = useEngagementSeries([metricId], breakdown || undefined);

  if (!metric) return null;

  const rows =
    result.status === "ok"
      ? result.data.rows.filter((r) => r.group.metric === metricId)
      : [];
  const seriesOrder = metric.series
    ? Object.keys(catalog.labels[metric.series] ?? {})
    : undefined;
  const allSeries = ordered(
    rows.map((r) => r.group.series),
    seriesOrder?.length ? seriesOrder : undefined,
  );
  const series =
    pickedSeries && allSeries.includes(pickedSeries)
      ? pickedSeries
      : allSeries[0];

  const controls = (
    <>
      {metrics.length > 1 && (
        <OptionButtons
          label="Measure"
          options={metrics.map((id) => ({
            value: id,
            label: catalog.metrics.find((m) => m.id === id)?.title ?? id,
          }))}
          value={metricId}
          onChange={setMetricId}
        />
      )}
      {breakdown && metric.series && allSeries.length > 1 && (
        <OptionButtons
          label="Series"
          options={allSeries.map((value) => ({
            value,
            label: seriesLabel(catalog, metric, value),
          }))}
          value={series}
          onChange={setPickedSeries}
        />
      )}
      <OptionButtons
        label="View"
        options={VIEW_OPTIONS}
        value={view}
        onChange={setView}
      />
    </>
  );

  return (
    <InsightCard
      title={title ?? metric.title}
      description={description}
      className={className}
      controls={controls}
      footer={[
        breakdown
          ? "One line per group (largest groups first); every group is in the table."
          : null,
        latestSeries && allSeries.length > latestSeries && !breakdown
          ? `Chart shows the latest ${latestSeries}; the table has all.`
          : null,
      ]}
    >
      <SeriesBody
        result={result}
        rows={rows}
        height={height}
        render={() =>
          view === "table" ? (
            <MetricTable
              catalog={catalog}
              metric={metric}
              breakdown={breakdown}
              rows={rows}
            />
          ) : (
            <MetricChart
              catalog={catalog}
              metric={metric}
              breakdown={breakdown}
              rows={rows}
              series={breakdown ? series : null}
              allSeries={
                latestSeries && !breakdown
                  ? allSeries.slice(-latestSeries)
                  : allSeries
              }
              chart={chart}
              referenceX={referenceX}
              height={height}
            />
          )
        }
      />
      <details className="mt-3 text-xs text-muted-foreground">
        <summary className="cursor-pointer select-none">
          How this is counted
        </summary>
        <p className="mt-1 leading-relaxed">{metric.description}</p>
      </details>
    </InsightCard>
  );
}

function SeriesBody({
  result,
  rows,
  height,
  render,
}: {
  result: Loadable<unknown>;
  rows: EngagementRow[];
  height: number;
  render: () => ReactNode;
}) {
  if (result.status === "loading") {
    return <Skeleton className="w-full" style={{ height }} />;
  }
  if (result.status === "error") {
    return (
      <p
        className="flex items-center justify-center text-sm text-muted-foreground"
        style={{ height }}
      >
        Could not load this chart.
      </p>
    );
  }
  if (rows.length === 0) return <EmptyState height={height} />;
  return <>{render()}</>;
}

/** Keys of the chart: series without a breakdown, else the largest groups. */
function chartKeys(
  catalog: EngagementCatalog,
  metric: EngagementMetric,
  breakdown: string,
  rows: EngagementRow[],
  allSeries: string[],
): ChartKey[] {
  if (!breakdown) {
    return allSeries.map((value, i) => ({
      id: `k${i}`,
      value,
      label: seriesLabel(catalog, metric, value),
    }));
  }
  const users = new Map<string, number>();
  for (const r of rows) {
    const value = r.group[breakdown];
    users.set(value, Math.max(users.get(value) ?? 0, r.values.nUsers));
  }
  return [...users.entries()]
    .sort(([, a], [, b]) => b - a)
    .slice(0, MAX_KEYS)
    .map(([value], i) => ({
      id: `k${i}`,
      value,
      label: breakdownValueLabel(catalog, breakdown, value),
    }));
}

function MetricChart({
  catalog,
  metric,
  breakdown,
  rows,
  series,
  allSeries,
  chart,
  referenceX,
  height,
}: {
  catalog: EngagementCatalog;
  metric: EngagementMetric;
  breakdown: string;
  rows: EngagementRow[];
  /** With a breakdown: the one series shown. */
  series: string | null;
  allSeries: string[];
  chart: ChartKind;
  referenceX?: string;
  height: number;
}) {
  const shown = series === null ? rows : rows.filter((r) => r.group.series === series);
  const keys = chartKeys(catalog, metric, breakdown, shown, allSeries);
  const keyOf = (r: EngagementRow) =>
    keys.find((k) => k.value === (breakdown ? r.group[breakdown] : r.group.series))?.id;

  const byX = new Map<string, { index: number; point: Record<string, unknown> }>();
  for (const r of shown) {
    const id = keyOf(r);
    if (!id) continue;
    const entry = byX.get(r.group.x) ?? {
      index: r.xIndex,
      point: { x: pointLabel(catalog, metric, r.group.x) },
    };
    entry.point[id] = r.values.value;
    byX.set(r.group.x, entry);
  }
  // Weekly charts get every week of the snapshot, so weeks where nothing was
  // published show as gaps instead of being joined across.
  if (metric.xAxis === "CALENDAR_WEEK" && catalog.batch) {
    const start = new Date(`${catalog.batch.periodStart}T00:00:00Z`);
    const last = new Date(`${catalog.batch.asOfWeek}T00:00:00Z`);
    for (let d = start, i = 0; d <= last; i++) {
      const week = d.toISOString().slice(0, 10);
      if (!byX.has(week)) {
        byX.set(week, { index: i, point: { x: xLabel(metric.xAxis, week) } });
      }
      d = new Date(d.getTime() + 7 * 24 * 60 * 60 * 1000);
    }
  }
  const data = [...byX.values()]
    .sort((a, b) => a.index - b.index)
    .map((e) => e.point);

  const config = Object.fromEntries(
    keys.map((k, i) => [
      k.id,
      { label: k.label, color: SERIES_COLORS[i % SERIES_COLORS.length] },
    ]),
  ) satisfies ChartConfig;
  const unit = metric.unit;
  // Recharts 2 reads its direct children (arrays flatten, fragments do not).
  const axes = [
    <CartesianGrid key="grid" strokeDasharray="3 3" vertical={false} />,
    <XAxis
      key="x"
      dataKey="x"
      tick={{ fontSize: 11 }}
      label={
        metric.xAxis === "CALENDAR_WEEK"
          ? undefined
          : {
              value: xTitle(metric),
              position: "insideBottom",
              offset: -4,
              fontSize: 11,
            }
      }
    />,
    <YAxis
      key="y"
      tick={{ fontSize: 11 }}
      tickFormatter={axisTick(unit)}
      allowDecimals={unit !== "users" && unit !== "count"}
      domain={unit === "share" ? [0, 1] : [0, "auto"]}
      width={48}
    />,
    <ChartTooltip
      key="tooltip"
      content={
        <ChartTooltipContent
          formatter={(value, name, item) => (
            <>
              <div
                className="h-2.5 w-2.5 shrink-0 rounded-[2px]"
                style={{ background: item.color ?? item.payload?.fill }}
              />
              <div className="flex flex-1 justify-between gap-4">
                <span className="text-muted-foreground">
                  {config[String(name)]?.label ?? name}
                </span>
                <span className="font-mono font-medium tabular-nums">
                  {formatValue(unit, Number(value))}
                </span>
              </div>
            </>
          )}
        />
      }
    />,
    keys.length > 1 ? (
      <ChartLegend key="legend" content={<ChartLegendContent />} />
    ) : null,
    referenceX !== undefined ? (
      <ReferenceLine
        key="ref"
        x={pointLabel(catalog, metric, referenceX)}
        stroke="var(--muted-foreground)"
        strokeDasharray="4 4"
      />
    ) : null,
  ];

  return (
    <ChartContainer config={config} className="w-full" style={{ height }}>
      {chart === "area" && !breakdown ? (
        <AreaChart data={data} margin={{ bottom: 12 }}>
          {axes}
          {keys.map((k) => (
            <Area
              key={k.id}
              dataKey={k.id}
              type="monotone"
              stackId="total"
              stroke={`var(--color-${k.id})`}
              fill={`var(--color-${k.id})`}
              fillOpacity={0.35}
            />
          ))}
        </AreaChart>
      ) : chart === "bar" || (chart === "stackedBar" && !breakdown) ? (
        <BarChart data={data} margin={{ bottom: 12 }}>
          {axes}
          {keys.map((k) => (
            <Bar
              key={k.id}
              dataKey={k.id}
              fill={`var(--color-${k.id})`}
              stackId={chart === "stackedBar" ? "total" : undefined}
              radius={chart === "bar" ? 3 : 0}
            />
          ))}
        </BarChart>
      ) : (
        <LineChart data={data} margin={{ bottom: 12 }}>
          {axes}
          {keys.map((k) => (
            <Line
              key={k.id}
              dataKey={k.id}
              type="monotone"
              stroke={`var(--color-${k.id})`}
              strokeWidth={2}
              // Small dots keep weeks between two gaps visible.
              dot={data.length < 16 ? true : { r: 1.5 }}
              connectNulls={false}
            />
          ))}
        </LineChart>
      )}
    </ChartContainer>
  );
}

function MetricTable({
  catalog,
  metric,
  breakdown,
  rows,
  maxHeight = 360,
}: {
  catalog: EngagementCatalog;
  metric: EngagementMetric;
  breakdown: string;
  rows: EngagementRow[];
  maxHeight?: number;
}) {
  const breakdownLabel = catalog.breakdowns.find((b) => b.key === breakdown)?.label;
  return (
    <div className="overflow-auto" style={{ maxHeight }}>
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-card text-muted-foreground">
          <tr className="border-b">
            <th className="py-2 pr-3 text-left font-medium">
              {xTitle(metric)}
            </th>
            {metric.series && (
              <th className="py-2 pr-3 text-left font-medium">Series</th>
            )}
            {breakdownLabel && (
              <th className="py-2 pr-3 text-left font-medium">
                {breakdownLabel}
              </th>
            )}
            <th className="py-2 pl-3 text-right font-medium">Value</th>
            <th className="py-2 pl-3 text-right font-medium">Users</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b last:border-0">
              <td className="py-2 pr-3">{pointLabel(catalog, metric, r.group.x)}</td>
              {metric.series && (
                <td className="py-2 pr-3">
                  {seriesLabel(catalog, metric, r.group.series)}
                </td>
              )}
              {breakdownLabel && (
                <td className="py-2 pr-3">
                  {breakdownValueLabel(catalog, breakdown, r.group[breakdown])}
                </td>
              )}
              <td className="py-2 pl-3 text-right tabular-nums">
                {formatValue(metric.unit, r.values.value)}
              </td>
              <td className="py-2 pl-3 text-right tabular-nums">
                {r.values.nUsers.toLocaleString("en")}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── Dimension match ───────────────────────────────────────

/**
 * One small chart per learning dimension: its matching behaviour by how much
 * content the user had completed in that dimension. A dimension without
 * published data says so instead of showing a proxy.
 */
export function DimensionMatchCard({
  catalog,
  breakdown,
}: {
  catalog: EngagementCatalog;
  breakdown: string;
}) {
  const metric = catalog.metrics.find((m) => m.id === "dimensionMatch");
  const result = useEngagementSeries(["dimensionMatch"], breakdown || undefined);
  const [view, setView] = useState<View>("chart");
  if (!metric) return null;

  const rows = result.status === "ok" ? result.data.rows : [];
  const measures = catalog.labels.dimensionMeasure ?? {};
  const dimensions = catalog.dimensions.filter((d) => d.code in measures);

  return (
    <InsightCard
      title="Content in a dimension vs. its behaviour"
      description="Each panel compares users by how much content they had completed in one learning dimension before the week, with the behaviour that belongs to that dimension (per active week)."
      controls={
        <OptionButtons
          label="View"
          options={VIEW_OPTIONS}
          value={view}
          onChange={setView}
        />
      }
      className="lg:col-span-2"
    >
      <SeriesBody
        result={result}
        rows={rows}
        height={240}
        render={() =>
          view === "table" ? (
            <MetricTable
              catalog={catalog}
              metric={metric}
              breakdown={breakdown}
              rows={rows}
            />
          ) : (
            <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
              {dimensions.map((dimension) => {
                const own = rows.filter((r) => r.group.series === dimension.code);
                const shareMetric: EngagementMetric = {
                  ...metric,
                  unit: measures[dimension.code]?.toLowerCase().includes("share")
                    ? "share"
                    : "perUser",
                };
                return (
                  <div key={dimension.code} className="grid gap-2">
                    <div>
                      <p className="text-sm font-medium">{dimension.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {measures[dimension.code]}
                      </p>
                    </div>
                    {own.length === 0 ? (
                      <p className="flex h-[180px] items-center justify-center rounded-md border border-dashed text-xs text-muted-foreground">
                        No published data for this dimension yet.
                      </p>
                    ) : (
                      <MetricChart
                        catalog={catalog}
                        metric={shareMetric}
                        breakdown={breakdown}
                        rows={own}
                        series={null}
                        allSeries={[dimension.code]}
                        chart="bar"
                        height={180}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )
        }
      />
      <details className="mt-3 text-xs text-muted-foreground">
        <summary className="cursor-pointer select-none">
          How this is counted
        </summary>
        <p className="mt-1 leading-relaxed">{metric.description}</p>
      </details>
    </InsightCard>
  );
}
