// Shown the moment a page is opened, while its content is still on its way (used by every loading.tsx).
const PageSkeleton = () => (
    <div className="space-y-4" role="status" aria-label="Loading">
        <div className="animate-pulse rounded-2xl border bg-card p-5">
            <div className="h-3 w-24 rounded bg-muted" />
            <div className="mt-3 h-6 w-1/3 rounded bg-muted" />
            <div className="mt-2 h-3 w-1/2 rounded bg-muted" />
        </div>
        {[0, 1, 2].map((i) => (
            <div key={i} className="animate-pulse rounded-2xl border bg-card p-4">
                <div className="flex items-center gap-3">
                    <div className="h-11 w-11 shrink-0 rounded-[30%] bg-muted" />
                    <div className="flex-1 space-y-2">
                        <div className="h-3 w-1/3 rounded bg-muted" />
                        <div className="h-3 w-1/4 rounded bg-muted" />
                    </div>
                </div>
                <div className="mt-4 space-y-2">
                    <div className="h-3 rounded bg-muted" />
                    <div className="h-3 w-5/6 rounded bg-muted" />
                </div>
            </div>
        ))}
    </div>
);

export default PageSkeleton;
