import { type NextRequest, NextResponse } from "next/server";
import { APIError } from "better-auth/api";
import { auth, ensureAdminUser } from "../../../lib/auth";
import { todayDateParam } from "../../../lib/journal-date";

const SAFE_ERROR_REDIRECT = "/login?error=1";

function appendSetCookieHeaders(target: NextResponse, source: Headers): number {
  let appended = 0;
  for (const [name, value] of source.entries()) {
    if (name.toLowerCase() === "set-cookie") {
      target.headers.append("set-cookie", value);
      appended += 1;
    }
  }

  return appended;
}

export async function POST(request: NextRequest) {
  await ensureAdminUser();

  const formData = await request.formData();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    const errorRedirect = NextResponse.redirect(new URL(SAFE_ERROR_REDIRECT, request.url));
    errorRedirect.headers.set("cache-control", "no-store");
    return errorRedirect;
  }

  try {
    const signInResponse = await auth.api.signInEmail({
      headers: request.headers,
      body: {
        email,
        password,
        rememberMe: true
      },
      asResponse: true
    });

    if (!signInResponse.ok) {
      const errorRedirect = NextResponse.redirect(new URL(SAFE_ERROR_REDIRECT, request.url));
      errorRedirect.headers.set("cache-control", "no-store");
      return errorRedirect;
    }

    const successRedirect = NextResponse.redirect(new URL(`/journal/${todayDateParam()}`, request.url));
    successRedirect.headers.set("cache-control", "no-store");
    const cookieCount = appendSetCookieHeaders(successRedirect, signInResponse.headers);
    if (cookieCount === 0) {
      const errorRedirect = NextResponse.redirect(new URL(SAFE_ERROR_REDIRECT, request.url));
      errorRedirect.headers.set("cache-control", "no-store");
      return errorRedirect;
    }

    return successRedirect;
  } catch (error) {
    if (error instanceof APIError) {
      const errorRedirect = NextResponse.redirect(new URL(SAFE_ERROR_REDIRECT, request.url));
      errorRedirect.headers.set("cache-control", "no-store");
      return errorRedirect;
    }

    throw error;
  }
}
