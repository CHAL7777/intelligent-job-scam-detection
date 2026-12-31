import { NextResponse, type NextRequest } from "next/server";

/** Forwards /api/* to FastAPI, so the browser only ever talks to this app. */
export function proxy(request: NextRequest) {
  const target = new URL(process.env.BACKEND_URL ?? "http://127.0.0.1:8000");
  // Assigning the parts keeps the host fixed, whatever the path contains.
  target.pathname = request.nextUrl.pathname.slice("/api".length);
  target.search = request.nextUrl.search;
  // Next.js fills x-forwarded-for from the connection when no reverse proxy set it.
  // Passing it on lets the API limit each visitor separately.
  return NextResponse.rewrite(target, { request: { headers: new Headers(request.headers) } });
}

export const config = { matcher: "/api/:path*" };
