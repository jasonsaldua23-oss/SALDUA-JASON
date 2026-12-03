import { redirect } from "next/navigation";
import NotFoundCard from "@/components/layout/NotFoundCard";
import { isCommunityRole } from "@/lib/constants";
import { getViewer } from "@/lib/viewer";

// "/u/me" opens your own profile (used by links in notifications and emails, which do not know your address).
// No profile address can be "me": they are made from a first and a last name joined by a dash.
export default async function MyProfilePage() {
    const viewer = await getViewer();
    if (!isCommunityRole(viewer.role)) return <NotFoundCard />;
    redirect(`/u/${viewer.slug}`);
}
