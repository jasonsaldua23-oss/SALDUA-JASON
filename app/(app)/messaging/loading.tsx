// the chat pane shows this while a conversation loads; the conversation list stays in place
const Loading = () => (
    <div className="flex flex-1 flex-col gap-3 p-4" role="status" aria-label="Loading conversation">
        {[40, 65, 50, 70].map((width, i) => (
            <div key={i} className={`h-10 animate-pulse rounded-2xl bg-muted ${i % 2 ? "self-end" : "self-start"}`} style={{ width: `${width}%` }} />
        ))}
    </div>
);

export default Loading;
