import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { apiBaseUrl } from "@/lib/public-env";

/**
 * Forwards `req` to `${apiBaseUrl()}${upstreamPath}` (plus the request's
 * query string) with the signed-in user's Keycloak access token, so the
 * token never reaches the browser. Callers must allowlist `upstreamPath`;
 * the backend enforces the admin role.
 */
export async function proxyWithAccessToken(
  req: NextRequest,
  upstreamPath: string,
): Promise<NextResponse> {
  let accessToken: string | undefined;
  let authHeaders: Headers | undefined;
  try {
    const result = await auth.api.getAccessToken({
      body: { providerId: "keycloak" },
      headers: req.headers,
      returnHeaders: true,
    });
    accessToken = result.response.accessToken;
    authHeaders = result.headers;
  } catch {
    // No session or no linked Keycloak account
  }
  if (!accessToken) {
    return NextResponse.json({ message: "Not signed in" }, { status: 401 });
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
  };
  let body: string | undefined;
  if (req.method !== "GET" && req.method !== "HEAD") {
    body = await req.text();
    if (body) {
      headers["content-type"] =
        req.headers.get("content-type") ?? "application/json";
    }
  }

  let upstream: Response;
  try {
    upstream = await fetch(
      `${apiBaseUrl()}${upstreamPath}${req.nextUrl.search}`,
      {
        method: req.method,
        headers,
        body: body || undefined,
        cache: "no-store",
      },
    );
  } catch (error) {
    // Backend down or unreachable: answer like a gateway instead of throwing.
    console.error(`Admin proxy: ${apiBaseUrl()} unreachable`, error);
    return NextResponse.json(
      { message: "The analytics backend is not reachable. Is it running?" },
      { status: 502 },
    );
  }

  // 204 and friends must not carry a body
  const empty = upstream.status === 204 || upstream.status === 304;
  const res = new NextResponse(empty ? null : upstream.body, {
    status: upstream.status,
    headers: empty
      ? undefined
      : {
          "content-type":
            upstream.headers.get("content-type") ?? "application/json",
        },
  });
  // Persist a refreshed token in the account cookie
  for (const cookie of authHeaders?.getSetCookie() ?? []) {
    res.headers.append("set-cookie", cookie);
  }
  return res;
}
