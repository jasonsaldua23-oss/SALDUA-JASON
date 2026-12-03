import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth/policy";
import { isPreviewPath } from "@/lib/auth/preview";

// Pages that need a signed-in person. This only checks that a session cookie exists, to send people
// straight to sign-in; every page and action still checks the session itself against the database.
// The preview pages (the feed, jobs and events) are open to guests; see lib/auth/preview.ts.
const PROTECTED = [
    "/feed", "/network", "/alumni", "/jobs", "/applications", "/messaging", "/notifications", "/search", "/settings", "/admin",
    "/onboarding", "/pending", "/u", "/posts", "/plans", "/mentorship", "/events", "/tracer", "/career", "/hiring",
    "/outcomes", "/review",
];

const isProtected = (pathname: string) => !isPreviewPath(pathname) &&
    (pathname === "/verify-email" || PROTECTED.some((path) => pathname === path || pathname.startsWith(`${path}/`)));

export function middleware(request: NextRequest) {
    const { pathname, search } = request.nextUrl;

    if (isProtected(pathname) && !request.cookies.has(SESSION_COOKIE)) {
        const url = request.nextUrl.clone();
        url.pathname = "/login";
        url.search = `?next=${encodeURIComponent(pathname + search)}`;
        return NextResponse.redirect(url);
    }

    // lets server pages know the current address (used to come back here after signing in)
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-pathname", pathname + search);
    return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
    matcher: ["/((?!_next/static|_next/image|icon.svg|favicon.ico).*)"],
};
