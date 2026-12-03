// Session cookie handling for pages and server actions
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { appUrl } from "@/lib/mail";
import { randomToken, sha256 } from "./crypto";
import { DEVICE_COOKIE, SESSION_COOKIE, SESSION_DAYS, SIGN_IN_CODE_MINUTES, SIGN_IN_COOKIE } from "./policy";
import { trustDevice } from "./two-factor";
import { deleteSession, deleteUserSessions, findSessionUser, insertSession, maybePruneExpiredAuthRecords } from "@/models/session.model";
import { toUser, touchLastSeen } from "@/models/user.model";

const secureCookies = () => appUrl().startsWith("https://");

export const requestMeta = () => {
    const h = headers();
    return {
        ip: h.get("x-forwarded-for")?.split(",")[0].trim() || h.get("x-real-ip") || null,
        userAgent: h.get("user-agent"),
    };
}

export const startSession = async (userId: number) => {
    const token = randomToken();
    const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60_000);
    await insertSession(sha256(token), userId, expires.toISOString(), requestMeta());
    cookies().set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: secureCookies(), path: "/", expires });
    maybePruneExpiredAuthRecords();
}

export const currentSessionHash = () => {
    const token = cookies().get(SESSION_COOKIE)?.value;
    return token ? sha256(token) : undefined;
}

export const endSession = async () => {
    const hash = currentSessionHash();
    if (hash) await deleteSession(hash);
    cookies().delete(SESSION_COOKIE);
}

// the signed-in person, looked up once per request
export const getCurrentUser = cache(async () => {
    const hash = currentSessionHash();
    if (!hash) return null;
    const row = await findSessionUser(hash);
    if (!row) return null;
    if (row.status === "suspended") {
        await deleteUserSessions(row.id);
        return null;
    }
    if (!row.last_seen_at || row.last_seen_at < new Date(Date.now() - 5 * 60_000).toISOString()) {
        await touchLastSeen(row.id);
    }
    return toUser(row);
});

// ---------- two-step sign-in ----------

export const setSignInCookie = (token: string) => {
    cookies().set(SIGN_IN_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: secureCookies(), path: "/", maxAge: SIGN_IN_CODE_MINUTES * 60 });
}

export const signInToken = () => cookies().get(SIGN_IN_COOKIE)?.value;

export const clearSignInCookie = () => {
    cookies().delete(SIGN_IN_COOKIE);
}

export const deviceToken = () => cookies().get(DEVICE_COOKIE)?.value;

export const rememberDevice = async (userId: number) => {
    const { token, expiresAt } = await trustDevice(userId, requestMeta().userAgent);
    cookies().set(DEVICE_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: secureCookies(), path: "/", expires: expiresAt });
}

export const clearDeviceCookie = () => {
    cookies().delete(DEVICE_COOKIE);
}
