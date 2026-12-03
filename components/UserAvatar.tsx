import { cn } from "@/lib/utils";

// the usual "no photo yet" picture: a plain head-and-shoulders figure on grey (colours follow light and dark mode)
const background = { fill: "hsl(var(--avatar-bg))" };
const figure = { fill: "hsl(var(--avatar-figure))" };
const Silhouette = () => (
    <svg viewBox="0 0 64 64" aria-hidden="true" className="absolute inset-0 h-full w-full">
        <rect width="64" height="64" style={background} />
        <circle cx="32" cy="25" r="12" style={figure} />
        <path d="M8 66c0-15 10.7-24 24-24s24 9 24 24z" style={figure} />
    </svg>
);

// Profile photo, or the silhouette when there is none. A plain <img>: photos are served as uploaded (next/image would
// only add its client code to every page, since resizing is off for these signed-in-only files).
const UserAvatar = ({ photoUrl, className }: {
    firstName: string,
    lastName: string,
    photoUrl?: string | null,
    className?: string,
}) => (
    <span aria-hidden="true" className={cn(
        "relative flex h-8 w-8 shrink-0 select-none overflow-hidden rounded-[30%] bg-muted",
        className
    )}>
        {photoUrl
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={photoUrl} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
            : <Silhouette />}
    </span>
);

export default UserAvatar;
