import { cache } from "react";
import { requireAppUser } from "@/lib/auth/guards";
import { getCurrentUser } from "@/lib/auth/session";
import { fileUrl } from "@/lib/files";
import { getAlumniDetails, getProfileBasics } from "@/models/profile.model";

export const getViewer = cache(async () => {
    const user = await requireAppUser();
    const [basics, alumni] = await Promise.all([
        getProfileBasics(user.id),
        user.role === "alumni" ? getAlumniDetails(user.id) : Promise.resolve(undefined),
    ]);
    return {
        ...user,
        headline: basics.headline,
        photoUrl: fileUrl(basics.photoFileId),
        bannerUrl: fileUrl(basics.bannerFileId),
        program: alumni?.program ?? null,
        gradYear: alumni?.gradYear ?? null,
    };
});

export type Viewer = Awaited<ReturnType<typeof getViewer>>;

export const getViewerOrGuest = cache(async () => ((await getCurrentUser()) ? getViewer() : null));
