"use client";

import {
  CorrelationNote,
  EngagementPage,
  MetricCard,
} from "@/components/engagement-ui";
import { Card, CardContent } from "@/components/ui/card";

const BEHAVIOUR = [
  "life.mealLogs",
  "life.meatFreeShare",
  "life.foodWasteActions",
  "life.swaps",
  "life.shoppingLists",
  "life.nutritionActions",
  "life.packagingActions",
  "life.processingActions",
];

/** F. A user's first months, all signup cohorts together. */
export function EngagementSinceRegistrationContent() {
  return (
    <EngagementPage>
      {(catalog, breakdown) => (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="border-dashed lg:col-span-2">
            <CardContent className="text-sm text-muted-foreground">
              Every chart puts users side by side by their own timeline: week 0
              is the week they registered. All users who registered inside the
              snapshot period are counted together, so week N only includes
              users who registered at least N weeks ago and the later weeks
              rest on fewer, earlier users. Empty cards mean the published
              batch is older than these metrics: generate a new engagement
              batch on Data Batches.
            </CardContent>
          </Card>
          <MetricCard
            catalog={catalog}
            breakdown={breakdown}
            metrics={["life.activeRate", "dropout.survival"]}
            title="Who is still here"
            description="Active share: active in exactly week N. Still using the app: active in week N or any later week."
            className="lg:col-span-2"
          />
          <MetricCard
            catalog={catalog}
            breakdown={breakdown}
            metrics={["life.dropoutRisk"]}
            description="Of the users still around at week N, how many were active for the last time that week (2-week drop-out rule)."
            chart="bar"
          />
          <MetricCard
            catalog={catalog}
            breakdown={breakdown}
            metrics={["life.sessions", "life.activeDays"]}
            title="How often they use the app"
            description="App sessions and active days per active user in week N."
          />
          <MetricCard
            catalog={catalog}
            breakdown={breakdown}
            metrics={["life.content"]}
            description="Items completed in week N per user (inactive users count as 0), by content type."
            chart="stackedBar"
            className="lg:col-span-2"
          />
          <MetricCard
            catalog={catalog}
            breakdown={breakdown}
            metrics={["life.cumulativeContent", "life.activated"]}
            title="Content so far"
            description="Items completed since registration per user, and the share who completed anything at all."
          />
          <MetricCard
            catalog={catalog}
            breakdown={breakdown}
            metrics={["life.quizCorrectRate"]}
            description="Do users answer quizzes better the longer they use the app?"
          />
          <MetricCard
            catalog={catalog}
            breakdown={breakdown}
            metrics={BEHAVIOUR}
            title="Behaviour"
            description="Behaviour per active user in week N after registration."
            className="lg:col-span-2"
          />
          <div className="lg:col-span-2">
            <CorrelationNote />
          </div>
        </div>
      )}
    </EngagementPage>
  );
}
