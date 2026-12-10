import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getAdminStatus } from "@/lib/admin";

/** Every engagement page is admin only; the backend enforces it on the data. */
export default async function EngagementLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { signedIn, admin } = await getAdminStatus(await headers());
  if (!signedIn) redirect("/sign-in");
  if (!admin) notFound();
  return children;
}
