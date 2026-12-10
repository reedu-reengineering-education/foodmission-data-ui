"use client";

import {
  CorrelationNote,
  DimensionMatchCard,
  EngagementPage,
  MetricCard,
} from "@/components/engagement-ui";

const MEASURES = [
  "mealLogs",
  "meatFreeShare",
  "foodWasteActions",
  "swaps",
  "shoppingLists",
  "nutritionActions",
  "packagingActions",
  "processingActions",
];

/** C + D. Behaviour over time and how it relates to content consumed. */
export function EngagementVsBehaviourContent() {
  return (
    <EngagementPage intro={<CorrelationNote />}>
      {(catalog, breakdown) => (
        <div className="grid gap-4 lg:grid-cols-2">
          <MetricCard
            catalog={catalog}
            breakdown={breakdown}
            metrics={MEASURES.map((m) => `behaviour.${m}`)}
            title="Behaviour over time"
            description="Per active user and week."
            className="lg:col-span-2"
          />
          <MetricCard
            catalog={catalog}
            breakdown={breakdown}
            metrics={[
              "dose.activeRate",
              ...MEASURES.map((m) => `dose.${m}`),
            ]}
            title="By content completed so far"
            description="Users grouped by how many quests and missions they had completed before each week."
            className="lg:col-span-2"
          />
          <MetricCard
            catalog={catalog}
            breakdown={breakdown}
            metrics={[
              "event.activeRate",
              ...MEASURES.map((m) => `event.${m}`),
            ]}
            title="Around the first completion"
            description="Users aligned on the week of their first completed quest or mission (week 0). Weeks without activity count as zero."
            referenceX="0"
            className="lg:col-span-2"
          />
          <MetricCard
            catalog={catalog}
            breakdown={breakdown}
            metrics={["earlyContentRetention"]}
            description="Do users who complete a mission in their first two weeks stay longer?"
            className="lg:col-span-2"
          />
          <DimensionMatchCard catalog={catalog} breakdown={breakdown} />
        </div>
      )}
    </EngagementPage>
  );
}
