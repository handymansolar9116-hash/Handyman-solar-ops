import { NextResponse } from "next/server";
import { requireIdentity } from "../cursor/identity";

export async function middleware(request: Request) {
  const pathname = new URL(request.url).pathname;
  const declared = Number(request.headers.get("content-length") || 0);
  if (pathname.startsWith("/api/") && declared > 64 * 1024) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }
  if (
    pathname === "/api/leads/intake" ||
    pathname === "/api/leads" ||
    pathname === "/api/gps/ping" ||
    pathname === "/api/whatsapp/webhook"
  ) {
    return NextResponse.next();
  }
  if (pathname.startsWith("/api/")) {
    const identity = await requireIdentity(request);
    if (identity instanceof Response) return identity;
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/api/:path*"],
};
