const SITE_ORIGIN = "https://filekind.tech";
const CLICKUP_ORIGIN = "https://api.clickup.com";
const MAX_CURSOR_LENGTH = 2048;

const workspacePath = /^\/api\/v2\/team$/;
const currentUserPath = /^\/api\/v2\/user$/;
const channelsPath =
  /^\/api\/v3\/workspaces\/[A-Za-z0-9_-]{1,128}\/chat\/channels$/;
const messagesPath =
  /^\/api\/v3\/workspaces\/[A-Za-z0-9_-]{1,128}\/chat\/channels\/[A-Za-z0-9_-]{1,128}\/messages$/;

function corsHeaders(origin: string | null): Headers {
  const headers = new Headers({
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type, Accept",
    "Access-Control-Max-Age": "600",
    "Cache-Control": "no-store",
    Vary: "Origin",
  });
  if (origin === SITE_ORIGIN) {
    headers.set("Access-Control-Allow-Origin", SITE_ORIGIN);
  }
  return headers;
}

function jsonResponse(
  status: number,
  message: string,
  origin: string | null,
  extraHeaders?: HeadersInit,
): Response {
  const headers = corsHeaders(origin);
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("X-Content-Type-Options", "nosniff");
  new Headers(extraHeaders).forEach((value, key) => headers.set(key, value));
  return new Response(JSON.stringify({ error: message }), { status, headers });
}

function hasOnlyQueryKeys(url: URL, allowed: string[]): boolean {
  const accepted = new Set(allowed);
  for (const [key] of url.searchParams) {
    if (!accepted.has(key) || url.searchParams.getAll(key).length !== 1) {
      return false;
    }
  }
  return true;
}

function isAllowedTarget(url: URL): boolean {
  if (workspacePath.test(url.pathname) || currentUserPath.test(url.pathname)) {
    return url.search === "";
  }

  if (channelsPath.test(url.pathname)) {
    const cursor = url.searchParams.get("cursor");
    return (
      hasOnlyQueryKeys(url, ["limit", "include_closed", "cursor"]) &&
      url.searchParams.get("limit") === "50" &&
      url.searchParams.get("include_closed") === "true" &&
      (cursor === null || (cursor.length > 0 && cursor.length <= MAX_CURSOR_LENGTH))
    );
  }

  if (messagesPath.test(url.pathname)) {
    const cursor = url.searchParams.get("cursor");
    return (
      hasOnlyQueryKeys(url, ["limit", "content_format", "cursor"]) &&
      url.searchParams.get("limit") === "50" &&
      url.searchParams.get("content_format") === "text/md" &&
      (cursor === null || (cursor.length > 0 && cursor.length <= MAX_CURSOR_LENGTH))
    );
  }

  return false;
}

function isFixedClickUpDestination(target: URL): boolean {
  return (
    target.protocol === "https:" &&
    target.hostname === "api.clickup.com" &&
    target.port === "" &&
    target.origin === CLICKUP_ORIGIN
  );
}

const worker = {
  async fetch(request: Request): Promise<Response> {
    const incomingUrl = new URL(request.url);
    const origin = request.headers.get("Origin");
    const allowedOrigin = origin === SITE_ORIGIN;

    if (request.method === "OPTIONS") {
      if (!allowedOrigin) {
        return jsonResponse(403, "Origin not allowed", origin);
      }
      if (!isAllowedTarget(incomingUrl)) {
        return jsonResponse(400, "ClickUp path or query is not allowed", origin);
      }
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    if (request.method !== "GET") {
      return jsonResponse(405, "Only GET and OPTIONS are allowed", origin, {
        Allow: "GET, OPTIONS",
      });
    }

    if (!allowedOrigin) {
      return jsonResponse(403, "Origin not allowed", origin);
    }

    if (!isAllowedTarget(incomingUrl)) {
      return jsonResponse(400, "ClickUp path or query is not allowed", origin);
    }

    const authorization = request.headers.get("Authorization");
    if (!authorization) {
      return jsonResponse(401, "Authorization is required", origin);
    }

    const destination = new URL(
      `${incomingUrl.pathname}${incomingUrl.search}`,
      CLICKUP_ORIGIN,
    );
    if (!isFixedClickUpDestination(destination)) {
      return jsonResponse(400, "Destination host is not allowed", origin);
    }

    let upstream: Response;
    try {
      upstream = await fetch(destination, {
        method: "GET",
        headers: {
          Authorization: authorization,
          Accept: request.headers.get("Accept") || "application/json",
        },
        redirect: "manual",
      });
    } catch {
      return jsonResponse(502, "Could not reach ClickUp", origin);
    }

    if (upstream.status >= 300 && upstream.status < 400) {
      return jsonResponse(502, "ClickUp returned an unexpected redirect", origin);
    }

    const headers = new Headers(upstream.headers);
    corsHeaders(origin).forEach((value, key) => headers.set(key, value));
    headers.delete("Set-Cookie");
    headers.set("X-Content-Type-Options", "nosniff");

    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers,
    });
  },
};

export default worker;
