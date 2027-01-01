import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Tokens = { access_token: string; refresh_token: string; expires_in: number };
type Context = { params: Promise<{ path: string[] }> };
const refreshes = new Map<string, Promise<Tokens | null>>();
const accessCookie = "liquidity_access";
const refreshCookie = "liquidity_refresh";
const allowed = [
  /^auth\/(register|login|logout)$/,
  /^users\/me$/,
  /^repositories$/,
  /^repositories\/[\w-]+$/,
  /^repositories\/[\w-]+\/(members|invitations|strategies|backtests)$/,
  /^repositories\/[\w-]+\/strategy-validation$/,
  /^strategies\/[\w-]+$/,
  /^strategies\/[\w-]+\/versions$/,
  /^strategies\/[\w-]+\/versions\/compare$/,
  /^strategy-versions\/[\w-]+$/,
  /^users\/[\w-]+$/,
  /^repositories\/[\w-]+\/members\/[\w-]+$/,
  /^invitations$/,
  /^invitations\/[\w-]+\/(accept|reject|revoke)$/,
  /^datasets$/,
  /^datasets\/[\w-]+(\/candles)?$/,
  /^backtests$/,
  /^backtests\/[\w-]+(\/(results|summary|trades|equity|logs|candles|indicators|markers|series|monthly|distribution|cancel))?$/,
  /^analytics\/compare$/,
];

function failure(status: number, message: string) {
  return NextResponse.json(
    { error: { code: `HTTP_${status}`, message, field_errors: [], request_id: null } },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function backend(path: string, method: string, body?: string | ArrayBuffer, access?: string, contentType?: string, key?: string) {
  const base = process.env.LIQUIDITY_API_URL || "http://127.0.0.1:8000";
  return fetch(`${base.replace(/\/$/, "")}/api/v1/${path}`, {
    method,
    headers: {
      ...(body ? { "Content-Type": contentType || "application/json" } : {}),
      ...(access ? { Authorization: `Bearer ${access}` } : {}),
      ...(key ? { "Idempotency-Key": key } : {}),
    },
    body,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(12000),
  });
}

async function refresh(token: string): Promise<Tokens | null> {
  const existing = refreshes.get(token);
  if (existing) return existing;
  const pending = (async () => {
    const response = await backend("auth/refresh", "POST", JSON.stringify({ refresh_token: token }));
    return response.ok ? (await response.json() as Tokens) : null;
  })();
  refreshes.set(token, pending);
  // Keep the rotated result briefly for concurrent requests using the old cookie.
  void pending.finally(() => {
    const timer = setTimeout(() => refreshes.delete(token), 5000);
    timer.unref();
  }).catch(() => {});
  return pending;
}

function setSession(response: NextResponse, tokens: Tokens, request: NextRequest) {
  const secure = request.headers.get("x-forwarded-proto") === "https" || request.nextUrl.protocol === "https:";
  const options = { httpOnly: true, sameSite: "strict" as const, secure, path: "/" };
  response.cookies.set(accessCookie, tokens.access_token, { ...options, maxAge: tokens.expires_in });
  response.cookies.set(refreshCookie, tokens.refresh_token, { ...options, maxAge: 7 * 86400 });
}

function clearSession(response: NextResponse) {
  response.cookies.set(accessCookie, "", { path: "/", maxAge: 0, httpOnly: true, sameSite: "strict" });
  response.cookies.set(refreshCookie, "", { path: "/", maxAge: 0, httpOnly: true, sameSite: "strict" });
}

async function handle(request: NextRequest, context: Context) {
  const { path: segments } = await context.params;
  const path = segments.join("/");
  if (!allowed.some((pattern) => pattern.test(path))) return failure(404, "Unknown endpoint");
  const method = request.method;
  if (method !== "GET") {
    const origin = request.headers.get("origin");
    try {
      if (!origin || new URL(origin).host !== request.headers.get("host")) return failure(403, "Invalid request origin");
    } catch { return failure(403, "Invalid request origin"); }
  }
  const length = Number(request.headers.get("content-length") || 0);
  const upload = path === "datasets" && method === "POST";
  const maximum = upload ? 10_100_000 : 16384;
  if (length > maximum) return failure(413, "Request too large");
  // Bound the stream as well, including requests without Content-Length.
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  if (method !== "GET" && method !== "DELETE" && request.body) {
    const reader = request.body.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maximum) { await reader.cancel(); return failure(413, "Request too large"); }
      chunks.push(new Uint8Array(value));
    }
  }
  const bytes = Buffer.concat(chunks);
  const body = size ? (upload ? Uint8Array.from(bytes).buffer : bytes.toString("utf8")) : undefined;
  const contentType = upload ? request.headers.get("content-type") || undefined : undefined;
  if (upload && !contentType?.startsWith("multipart/form-data;")) return failure(400, "Expected a CSV upload");
  const key = path === "backtests" && method === "POST" ? request.headers.get("idempotency-key") || undefined : undefined;
  if (key && !/^[\w-]{1,80}$/.test(key)) return failure(400, "Invalid request key");
  const query = new URLSearchParams();
  for (const key of ["offset", "limit", "bins"]) {
    const value = request.nextUrl.searchParams.get(key);
    if (value !== null && /^\d{1,8}$/.test(value)) query.set(key, value);
  }
  if (/^strategies\/[\w-]+\/versions\/compare$/.test(path) || path === "analytics/compare") {
    for (const key of ["left", "right"]) {
      const value = request.nextUrl.searchParams.get(key);
      if (value && /^[\w-]{1,36}$/.test(value)) query.set(key, value);
    }
  }
  const target = path + (query.size ? `?${query}` : "");
  try {
    if (path === "auth/login" && method === "POST") {
      const response = await backend(path, method, body);
      if (!response.ok) return new NextResponse(await response.text(), {
        status: response.status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
      });
      const tokens = await response.json() as Tokens;
      const result = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
      setSession(result, tokens, request);
      return result;
    }
    let access = request.cookies.get(accessCookie)?.value;
    const refreshToken = request.cookies.get(refreshCookie)?.value;
    let rotated: Tokens | null = null;
    let response: Response;
    if (path === "auth/register" && method === "POST") {
      response = await backend(path, method, body);
    } else {
      response = access ? await backend(target, method, body, access, contentType, key) : new Response(null, { status: 401 });
      if (response.status === 401 && refreshToken) {
        rotated = await refresh(refreshToken);
        if (rotated) {
          access = rotated.access_token;
          response = await backend(target, method, body, access, contentType, key);
        }
      }
    }
    const result = response.status === 204
      ? new NextResponse(null, { status: 204 })
      : new NextResponse(response.body ? await response.text() : JSON.stringify({
        error: { code: "HTTP_401", message: "Session expired", field_errors: [], request_id: null },
      }), { status: response.status, headers: { "Content-Type": "application/json" } });
    result.headers.set("Cache-Control", "no-store");
    if (path === "auth/logout" && method === "POST") clearSession(result);
    else if (rotated) setSession(result, rotated, request);
    else if (response.status === 401 && path !== "auth/register") clearSession(result);
    return result;
  } catch {
    const result = failure(503, "The Liquidity API is unavailable. Please try again.");
    if (path === "auth/logout") clearSession(result);
    return result;
  }
}

export { handle as GET, handle as POST, handle as PUT, handle as DELETE };
