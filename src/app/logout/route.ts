import { type NextRequest, NextResponse } from "next/server";
import { auth } from "../../lib/auth";

function appendSetCookieHeaders(target: NextResponse, source: Headers): void {
  for (const [name, value] of source.entries()) {
    if (name.toLowerCase() === "set-cookie") {
      target.headers.append("set-cookie", value);
    }
  }
}

export async function POST(request: NextRequest) {
  const signOutResponse = await auth.api.signOut({
    headers: request.headers,
    asResponse: true
  });

  const loginRedirect = NextResponse.redirect(new URL("/login", request.url));
  loginRedirect.headers.set("cache-control", "no-store");
  appendSetCookieHeaders(loginRedirect, signOutResponse.headers);
  return loginRedirect;
}
