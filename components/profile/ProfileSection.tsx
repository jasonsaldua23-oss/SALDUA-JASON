import { cn } from "@/lib/utils";

// one card on the profile page: heading, optional edit/add buttons, content
const ProfileSection = ({ id, title, actions, children, className }: {
    id: string,
    title: string,
    actions?: React.ReactNode,
    children: React.ReactNode,
    className?: string,
}) => (
    <section id={id} aria-labelledby={`${id}-heading`} className={cn("scroll-mt-20 rounded-2xl border bg-card p-6", className)}>
        <div className="mb-4 flex items-center justify-between gap-2">
            <h2 id={`${id}-heading`} className="text-lg font-semibold leading-tight">{title}</h2>
            {actions && <div className="flex items-center gap-1">{actions}</div>}
        </div>
        {children}
    </section>
);

export default ProfileSection;
