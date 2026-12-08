import { EngagementOverviewContent } from "@/components/engagement-overview-content";
import { PageShell } from "@/components/page-shell";
import { PAGE_TITLES } from "@/lib/page-titles";

export default function EngagementOverviewPage() {
  return (
    <PageShell title={PAGE_TITLES.engagement.overview}>
      <EngagementOverviewContent />
    </PageShell>
  );
}
