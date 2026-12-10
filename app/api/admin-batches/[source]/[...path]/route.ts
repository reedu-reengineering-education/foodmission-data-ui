import { NextRequest, NextResponse } from "next/server";
import { proxyWithAccessToken } from "@/lib/admin-proxy";

const SOURCES = new Set(["meal-log", "shopping-list", "engagement"]);
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

// Only the batch review routes, per method, so the proxy cannot be used to
// reach other backend routes with the user's token.
const ALLOWED: Record<string, RegExp> = {
  GET: new RegExp(`^batches(/${UUID})?$`, "i"),
  POST: /^batches\/(generate|run-daily)$/,
  PATCH: new RegExp(
    `^batches/${UUID}/(approve|publish|reject|supersede)$`,
    "i",
  ),
  DELETE: new RegExp(`^batches/${UUID}$`, "i"),
};

type Context = { params: Promise<{ source: string; path: string[] }> };

/**
 * Proxies the admin-only analytics batch endpoints
 * (`/analytics/{meal-log,shopping-list,engagement}/batches*`) with the signed-in user's
 * Keycloak access token. The backend enforces the admin role.
 */
async function handle(req: NextRequest, { params }: Context) {
  const { source, path: segments } = await params;
  const path = segments.join("/");
  if (!SOURCES.has(source) || !ALLOWED[req.method]?.test(path)) {
    return NextResponse.json({ message: "Not found" }, { status: 404 });
  }
  return proxyWithAccessToken(req, `/analytics/${source}/${path}`);
}

export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
