import Link from "next/link";

// newer / older links for admin lists that are read a page at a time
const Pager = ({ page, hasMore, base, path }: { page: number, hasMore: boolean, base: Record<string, string>, path: string }) => {
    if (page <= 1 && !hasMore) return null;
    const href = (target: number) => `${path}?${new URLSearchParams({ ...base, page: String(target) })}`;
    return (
        <nav aria-label="Pages" className="flex items-center justify-between border-t p-3 text-sm">
            {page > 1 ? <Link href={href(page - 1)} className="font-medium text-primary hover:underline">Newer</Link> : <span />}
            <span className="text-muted-foreground">Page {page}</span>
            {hasMore ? <Link href={href(page + 1)} className="font-medium text-primary hover:underline">Older</Link> : <span />}
        </nav>
    );
}

export default Pager;
