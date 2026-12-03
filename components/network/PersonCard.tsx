import Link from "next/link";
import UserAvatar from "@/components/UserAvatar";
import { fileUrl } from "@/lib/files";
import { cn } from "@/lib/utils";
import type { IPersonCard } from "@/models/connection.model";

// a person in a list or grid: photo, name, headline, degree program line, plus actions
const PersonCard = ({ person, detail, reasons, actions, layout = "row", className }: {
    person: IPersonCard,
    detail?: string | null,
    reasons?: string[],
    actions?: React.ReactNode,
    layout?: "row" | "tile",
    className?: string,
}) => {
    const name = `${person.firstName} ${person.lastName}`;
    const programLine = person.program ? `${person.program}${person.gradYear ? ` · Class of ${person.gradYear}` : ""}` : null;

    if (layout === "tile") {
        return (
            <article aria-label={name} className={cn("flex flex-col rounded-xl border bg-card p-4", className)}>
                <div className="flex items-start gap-3">
                    <Link href={`/u/${person.slug}`} tabIndex={-1} aria-hidden="true">
                        <UserAvatar firstName={person.firstName} lastName={person.lastName} photoUrl={fileUrl(person.photoFileId)} className="h-12 w-12 text-sm" />
                    </Link>
                    <div className="min-w-0">
                        <Link href={`/u/${person.slug}`} className="block truncate font-semibold underline-offset-2 hover:underline">{name}</Link>
                        <p className="line-clamp-2 text-xs text-muted-foreground">{person.headline || programLine}</p>
                    </div>
                </div>
                {reasons && reasons.length > 0 && (
                    <ul className="mt-3 flex flex-wrap gap-1.5">
                        {reasons.slice(0, 2).map((reason) => <li key={reason} className="rounded-md bg-secondary px-2 py-0.5 text-xs text-secondary-foreground">{reason}</li>)}
                    </ul>
                )}
                {actions && <div className="mt-auto flex flex-wrap gap-2 pt-3">{actions}</div>}
            </article>
        );
    }

    return (
        <article aria-label={name} className={cn("flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-3", className)}>
            <div className="flex min-w-0 flex-1 basis-[13rem] items-center gap-3">
                <Link href={`/u/${person.slug}`} tabIndex={-1} aria-hidden="true">
                    <UserAvatar firstName={person.firstName} lastName={person.lastName} photoUrl={fileUrl(person.photoFileId)} className="h-12 w-12 text-sm" />
                </Link>
                <div className="min-w-0 flex-1">
                    <Link href={`/u/${person.slug}`} className="block truncate font-semibold underline-offset-2 hover:underline">{name}</Link>
                    {person.headline && <p className="truncate text-sm">{person.headline}</p>}
                    {(detail || programLine) && <p className="truncate text-xs text-muted-foreground">{[detail, programLine].filter(Boolean).join(" · ")}</p>}
                </div>
            </div>
            {actions && <div className="ml-auto flex shrink-0 flex-wrap justify-end gap-2">{actions}</div>}
        </article>
    );
}

export default PersonCard;
