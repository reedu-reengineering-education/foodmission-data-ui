import { NextRequest, NextResponse } from "next/server";
import { proxyWithAccessToken } from "@/lib/admin-proxy";

// Admin insights and their catalog only, so the proxy cannot be used to
// reach other backend routes with the user's token.
const ALLOWED_PATH = /^(catalog|(usage|learning)\/[a-z][a-z-]*)$/;

/**
 * Proxies the admin-only `/analytics/admin/*` insights and catalog with the
 * signed-in user's Keycloak access token. The backend enforces the admin role.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const path = (await params).path.join("/");
  if (!ALLOWED_PATH.test(path)) {
    return NextResponse.json({ message: "Not found" }, { status: 404 });
  }
  return proxyWithAccessToken(req, `/analytics/admin/${path}`);
}
