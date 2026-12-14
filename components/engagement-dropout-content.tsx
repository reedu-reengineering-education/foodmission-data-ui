"use client";

import {
  CorrelationNote,
  EngagementPage,
  MetricCard,
} from "@/components/engagement-ui";
import { Card, CardContent } from "@/components/ui/card";

/** E. Who stops using the app, when, and what came before. */
export function EngagementDropoutContent() {
  return (
    <EngagementPage>
      {(catalog, breakdown) => (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="border-dashed lg:col-span-2">
            <CardContent className="text-sm text-muted-foreground">
              A user has <strong>dropped out</strong> when their last active
              week is followed by at least 2 inactive weeks up to the snapshot.
              Users active in the last 2 weeks are still undecided, so the most
              recent weeks are left out. Empty cards mean the published batch
              was generated before these metrics existed: generate a new
              engagement batch on Data Batches.
            </CardContent>
          </Card>
          <MetricCard
            catalog={catalog}
            breakdown={breakdown}
            metrics={["dropout.survival"]}
            description="Share of users still active N weeks after registering or later. The steepest drop shows when users leave."
            className="lg:col-span-2"
          />
          <MetricCard
            catalog={catalog}
            breakdown={breakdown}
            metrics={["dropout.weekly", "dropout.rate"]}
            title="Drop-outs over time"
            description="Users whose last active week was this week, and as a share of that week's active users."
            chart="bar"
          />
          <MetricCard
            catalog={catalog}
            breakdown={breakdown}
            metrics={["dropout.lifetime"]}
            description="Of the users who dropped out: how many weeks after registering they were last active."
            chart="bar"
          />
          <MetricCard
            catalog={catalog}
            breakdown={breakdown}
            metrics={["dropout.neverStarted"]}
            description="Users who registered but were never active in their first 2 weeks (by registration week)."
          />
          <MetricCard
            catalog={catalog}
            breakdown={breakdown}
            metrics={["dropout.returned"]}
            description="Users inactive for 2+ weeks who came back this week. High values mean the 2-week rule counts breaks as drop-outs."
          />
          <MetricCard
            catalog={catalog}
            breakdown={breakdown}
            metrics={["dropout.lastWeek"]}
            description="Did users complete content or fail a mission in their last week before dropping out, compared with their other active weeks?"
            chart="bar"
          />
          <MetricCard
            catalog={catalog}
            breakdown={breakdown}
            metrics={["earlyContentRetention"]}
            description="Users who completed a mission in their first 2 weeks vs. those who did not."
          />
          <div className="lg:col-span-2">
            <CorrelationNote />
          </div>
        </div>
      )}
    </EngagementPage>
  );
}
