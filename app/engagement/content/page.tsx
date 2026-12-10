import { EngagementContentContent } from "@/components/engagement-content-content";
import { PageShell } from "@/components/page-shell";
import { PAGE_TITLES } from "@/lib/page-titles";

export default function EngagementContentPage() {
  return (
    <PageShell title={PAGE_TITLES.engagement.content}>
      <EngagementContentContent />
    </PageShell>
  );
}
