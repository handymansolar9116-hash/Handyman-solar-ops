import { NextResponse } from "next/server";
import { requireIdentity } from "../cursor/identity";

export async function middleware(request: Request) {
  const pathname = new URL(request.url).pathname;
  if (pathname === "/api/leads/intake") {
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
