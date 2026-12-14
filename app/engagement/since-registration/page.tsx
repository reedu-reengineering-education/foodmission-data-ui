import { EngagementSinceRegistrationContent } from "@/components/engagement-since-registration-content";
import { PageShell } from "@/components/page-shell";
import { PAGE_TITLES } from "@/lib/page-titles";

export default function EngagementSinceRegistrationPage() {
  return (
    <PageShell title={PAGE_TITLES.engagement.sinceRegistration}>
      <EngagementSinceRegistrationContent />
    </PageShell>
  );
}
