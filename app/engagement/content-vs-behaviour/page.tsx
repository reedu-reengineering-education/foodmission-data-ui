import { EngagementVsBehaviourContent } from "@/components/engagement-vs-behaviour-content";
import { PageShell } from "@/components/page-shell";
import { PAGE_TITLES } from "@/lib/page-titles";

export default function EngagementVsBehaviourPage() {
  return (
    <PageShell title={PAGE_TITLES.engagement.contentVsBehaviour}>
      <EngagementVsBehaviourContent />
    </PageShell>
  );
}
