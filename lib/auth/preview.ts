// Pages anyone can look at before signing in: a read-only preview of Skillbridge.
// Everything a guest tries to *do* there (react, comment, apply, save, report, open a profile) asks them to sign in.
// Kept free of database and Node imports, because middleware.ts runs it on the edge.

const PREVIEW_PAGES = [/^\/feed$/, /^\/posts\/\d+$/, /^\/jobs$/, /^\/jobs\/\d+$/, /^\/events$/];

// pages outside the app that need no account at all
const OPEN_PAGES = ["/", "/login", "/signup", "/forgot-password", "/privacy"];

export const isPreviewPath = (pathname: string) => PREVIEW_PAGES.some((page) => page.test(pathname));

// where a guest may go without being asked to sign in first
export const isGuestPath = (pathname: string) =>
    isPreviewPath(pathname) || OPEN_PAGES.includes(pathname) || pathname.startsWith("/reset-password/") || pathname.startsWith("/join/");

// "/jobs?q=nurse" -> "/jobs"
export const pathnameOf = (path: string) => path.split(/[?#]/)[0] || "/";
