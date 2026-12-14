"use client";

import { EngagementPage, MetricCard } from "@/components/engagement-ui";

/** B. How much content users consume over time. */
export function EngagementContentContent() {
  return (
    <EngagementPage>
      {(catalog, breakdown) => (
        <div className="grid gap-4 lg:grid-cols-2">
          <MetricCard
            catalog={catalog}
            breakdown={breakdown}
            metrics={["completions"]}
            description="Completed items per week. Missions are split into those the rule engine verified and those users reported themselves."
            chart="stackedBar"
            className="lg:col-span-2"
          />
          <MetricCard
            catalog={catalog}
            breakdown={breakdown}
            metrics={["completionsByDimension"]}
            chart="stackedBar"
            className="lg:col-span-2"
          />
          <MetricCard
            catalog={catalog}
            breakdown={breakdown}
            metrics={["contentDistribution"]}
            description="Is content consumed by many users, or by a few very active ones?"
            chart="bar"
          />
          <MetricCard
            catalog={catalog}
            breakdown={breakdown}
            metrics={["quizCorrectRate"]}
          />
          <MetricCard
            catalog={catalog}
            breakdown={breakdown}
            metrics={["missionOutcomes"]}
            description="Missions completed and failed per week."
            chart="stackedBar"
            className="lg:col-span-2"
          />
        </div>
      )}
    </EngagementPage>
  );
}
