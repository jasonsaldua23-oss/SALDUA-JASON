import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import UserAvatar from "@/components/UserAvatar";

const ChatHeader = ({ person }: { person: { slug: string, firstName: string, lastName: string, headline: string, photoUrl: string | null } }) => (
    <div className="flex items-center gap-3 border-b px-3 py-2.5">
        <Link href="/messaging" className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-muted md:hidden" aria-label="Back to all conversations">
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </Link>
        <UserAvatar firstName={person.firstName} lastName={person.lastName} photoUrl={person.photoUrl} className="h-10 w-10 text-sm" />
        <div className="min-w-0">
            <h2 className="truncate font-semibold">
                <Link href={`/u/${person.slug}`} className="underline-offset-2 hover:underline">{person.firstName} {person.lastName}</Link>
            </h2>
            {person.headline && <p className="truncate text-xs text-muted-foreground">{person.headline}</p>}
        </div>
    </div>
);

export default ChatHeader;
