import { NextResponse, type NextRequest } from "next/server";
import { newAddress } from "@/lib/old-routes";

/** Leads the addresses from before December 2026 to the new ones. It opens nothing: the new address asks who is there. */
export function proxy(request: NextRequest) {
  const address = newAddress(request.nextUrl.pathname + request.nextUrl.search);
  if (!address) return NextResponse.next();
  const url = new URL(address, request.url);
  // What a page that was already open sends has to arrive as it is. The form takes a redirect for "signed out".
  if (request.method !== "GET" && request.method !== "HEAD") return NextResponse.rewrite(url);
  // Asked again each time. A browser that remembered it would be stuck if we ever go back to the version before.
  return NextResponse.redirect(url, { status: 308, headers: { "Cache-Control": "no-cache" } });
}

export const config = {
  matcher: ["/masuk/:path*", "/ganti-sandi", "/laporan/:path*", "/desa/:path*", "/notulen/:path*", "/foto/:path*", "/admin/:path*"],
};
