import type { NextRequest } from "next/server";
import { verifyEmailWithToken } from "@/lib/auth/service";
import { getCurrentUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

const redirectTo = (path: string) => new Response(null, { status: 303, headers: { Location: path } });

export const GET = async (_request: NextRequest, { params }: { params: { token: string } }) => {
    const verified = await verifyEmailWithToken(params.token);
    const signedIn = await getCurrentUser();

    if (!verified) return redirectTo(signedIn ? "/verify-email?invalid=1" : "/login");
    if (signedIn?.id === verified.id) return redirectTo(verified.status === "onboarding" ? "/onboarding" : "/feed");
    return redirectTo("/login?verified=1");
}
