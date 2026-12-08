"use client";

import { EngagementPage, MetricCard } from "@/components/engagement-ui";

/** A. How engagement changes over time. */
export function EngagementOverviewContent() {
  return (
    <EngagementPage>
      {(catalog, breakdown) => (
        <div className="grid gap-4 lg:grid-cols-2">
          <MetricCard
            catalog={catalog}
            breakdown={breakdown}
            metrics={["activeUsers", "activeRate"]}
            title="Active users"
            className="lg:col-span-2"
          />
          <MetricCard
            catalog={catalog}
            breakdown={breakdown}
            metrics={["retention"]}
            description="Each line is a signup month: the share of its users still active N weeks after registering."
            latestSeries={5}
            className="lg:col-span-2"
          />
          <MetricCard
            catalog={catalog}
            breakdown={breakdown}
            metrics={["activeDays", "sessions"]}
            title="Intensity"
            description="How much active users use the app in a week."
          />
          <MetricCard
            catalog={catalog}
            breakdown={breakdown}
            metrics={["inactive4w"]}
            description="Users who have not been active for the last 4 weeks."
          />
          <MetricCard
            catalog={catalog}
            breakdown={breakdown}
            metrics={["newUsers"]}
            chart="bar"
          />
        </div>
      )}
    </EngagementPage>
  );
}
