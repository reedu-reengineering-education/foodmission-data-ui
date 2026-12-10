import { EngagementDropoutContent } from "@/components/engagement-dropout-content";
import { PageShell } from "@/components/page-shell";
import { PAGE_TITLES } from "@/lib/page-titles";

export default function EngagementDropoutPage() {
  return (
    <PageShell title={PAGE_TITLES.engagement.dropout}>
      <EngagementDropoutContent />
    </PageShell>
  );
}
