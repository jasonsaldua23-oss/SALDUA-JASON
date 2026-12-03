"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ChevronUp, Ellipsis, Flag, MessageSquareText, Share2, Trash2 } from "lucide-react";
import UserAvatar from "@/components/UserAvatar";
import FormMessage from "@/components/forms/FormMessage";
import SubmitButton from "@/components/forms/SubmitButton";
import { useSaveForm } from "@/components/forms/useSaveForm";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import LazyDropdownMenu from "@/components/ui/lazy-dropdown-menu";
import { addCommentAction, createPostAction, deleteCommentAction, reactAction } from "@/lib/actions/feed";
import { COMMENT_MAX_LENGTH, REACTION_LABELS, REACTION_TYPES, type ReactionType } from "@/lib/constants";
import { cn } from "@/lib/utils";
import ReactionIcon, { REACTION_COLORS } from "./ReactionIcon";
import ReportDialog from "./ReportDialog";
import RichText from "./RichText";

export type CommentView = {
    id: number,
    body: string,
    timeAgo: string,
    fullTime: string,
    author: { id: number, slug: string, name: string, firstName: string, lastName: string, headline: string, photoUrl: string | null },
};

type Viewer = { id: number, role: string, firstName: string, lastName: string, photoUrl: string | null };

// ---------- one comment ----------

const CommentMenu = ({ comment, canDelete, canReport }: { comment: CommentView, canDelete: boolean, canReport: boolean }) => {
    const [reporting, setReporting] = useState(false);
    const [pending, startTransition] = useTransition();
    if (!canDelete && !canReport) return null;

    const remove = () => startTransition(async () => {
        const result = await deleteCommentAction(comment.id, {});
        if (!result.ok) toast.error(result.message ?? "Could not remove the comment.");
    });

    return (
        <>
            <LazyDropdownMenu contentProps={{ align: "end" }}
                trigger={
                    <Button variant="ghost" size="icon" className="h-7 w-7" aria-label={`More options for ${comment.author.name}'s comment`} disabled={pending}>
                        <Ellipsis className="h-4 w-4" aria-hidden="true" />
                    </Button>
                }
                items={({ DropdownMenuItem: Item }) => <>
                    {canDelete && <Item onSelect={remove}><Trash2 className="h-4 w-4" aria-hidden="true" /> Remove comment</Item>}
                    {canReport && <Item onSelect={() => setReporting(true)}><Flag className="h-4 w-4" aria-hidden="true" /> Report comment</Item>}
                </>} />
            {canReport && <ReportDialog target="comment" id={comment.id} open={reporting} onOpenChange={setReporting} />}
        </>
    );
}

// ---------- add a comment ----------

const CommentForm = ({ postId, viewer, inputRef }: { postId: number, viewer: Viewer, inputRef: React.RefObject<HTMLTextAreaElement> }) => {
    const formRef = useRef<HTMLFormElement>(null);
    const [state, formAction] = useSaveForm(addCommentAction.bind(null, postId), () => formRef.current?.reset());
    const error = state.errors?.body?.[0] ?? (state.ok ? undefined : state.message);

    return (
        <form ref={formRef} action={formAction} className="flex items-start gap-2" noValidate>
            <UserAvatar firstName={viewer.firstName} lastName={viewer.lastName} photoUrl={viewer.photoUrl} className="mt-0.5 h-9 w-9" />
            <div className="flex-1 space-y-1">
                <label htmlFor={`comment-${postId}`} className="sr-only">Add a comment</label>
                <textarea ref={inputRef} id={`comment-${postId}`} name="body" rows={1} maxLength={COMMENT_MAX_LENGTH} placeholder="Add a comment…"
                    className="min-h-[2.5rem] w-full resize-y rounded-2xl border border-input bg-card px-4 py-2 text-sm placeholder:text-muted-foreground"
                    aria-invalid={error ? true : undefined} aria-describedby={error ? `comment-${postId}-error` : undefined} />
                {error && <p id={`comment-${postId}-error`} className="px-2 text-xs font-medium text-destructive">{error}</p>}
            </div>
            <SubmitButton size="sm" className="mt-1" pendingText="Posting…">Post</SubmitButton>
        </form>
    );
}

// ---------- share (repost) ----------

const RepostForm = ({ postId, original, close }: { postId: number, original: { authorName: string, snippet: string }, close: () => void }) => {
    const [state, formAction] = useSaveForm(createPostAction, close);
    return (
        <form action={formAction} className="space-y-4" noValidate>
            <FormMessage message={state.ok ? undefined : state.message} />
            <input type="hidden" name="repostOf" value={postId} />
            <label htmlFor="repost-body" className="block text-sm font-medium">Add your thoughts (optional)</label>
            <textarea id="repost-body" name="body" rows={3} maxLength={3000} defaultValue={state.values?.body}
                className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm" />
            <blockquote className="rounded-lg border-l-4 border-gold bg-muted/60 px-3 py-2 text-sm">
                <p className="font-semibold">{original.authorName}</p>
                <p className="line-clamp-3 text-muted-foreground">{original.snippet || "Shared a photo or link"}</p>
            </blockquote>
            <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={close}>Cancel</Button>
                <SubmitButton pendingText="Sharing…">Share</SubmitButton>
            </div>
        </form>
    );
}

// ---------- the bar under a post, plus its comments ----------

const PostInteractions = ({ postId, postAuthorId, myReaction, reactions, repostCount, canInteract, guest = false, viewer, comments, defaultOpen = false, repostOriginal }: {
    postId: number,
    postAuthorId: number,
    myReaction: ReactionType | null,
    reactions: Partial<Record<ReactionType, number>>,
    repostCount: number,
    canInteract: boolean,
    guest?: boolean,           // previewing without an account: comments can be read, everything else asks to sign in
    viewer: Viewer,
    comments: CommentView[],
    defaultOpen?: boolean,
    repostOriginal: { authorName: string, snippet: string } | null,   // null: cannot be reposted (original removed)
}) => {
    const [open, setOpen] = useState(defaultOpen);
    const [reposting, setReposting] = useState(false);
    const [optimisticReaction, setOptimisticReaction] = useState<ReactionType | null>(myReaction);
    const [, startTransition] = useTransition();
    const inputRef = useRef<HTMLTextAreaElement>(null);
    const disabledNote = canInteract ? undefined : "Available once career services verifies your account";

    useEffect(() => { setOptimisticReaction(myReaction); }, [myReaction]);

    const effectiveReactions: Partial<Record<ReactionType, number>> = { ...reactions };
    if (myReaction !== optimisticReaction) {
        if (myReaction) effectiveReactions[myReaction] = Math.max(0, (effectiveReactions[myReaction] ?? 1) - 1);
        if (optimisticReaction) effectiveReactions[optimisticReaction] = (effectiveReactions[optimisticReaction] ?? 0) + 1;
    }
    const topReactions = REACTION_TYPES
        .filter((type) => (effectiveReactions[type] ?? 0) > 0)
        .sort((a, b) => (effectiveReactions[b] ?? 0) - (effectiveReactions[a] ?? 0))
        .slice(0, 3);
    const reactionTotal = REACTION_TYPES.reduce((sum, type) => sum + (effectiveReactions[type] ?? 0), 0);
    const commentCount = comments.length;

    const react = (type: ReactionType) => {
        const next = optimisticReaction === type ? null : type;
        setOptimisticReaction(next);
        startTransition(async () => {
            const result = await reactAction(postId, type, {});
            if (!result.ok) {
                setOptimisticReaction(myReaction);
                toast.error(result.message ?? "Could not save your reaction.");
            }
        });
    };

    const openComments = () => {
        if (guest) { setOpen((current) => !current); return; }
        setOpen(true);
        setTimeout(() => inputRef.current?.focus(), 0);
    }

    return (
        <div>
            {/* compact actions with their counts, left-aligned; the most used reactions sit at the far end */}
            <div className="flex flex-wrap items-center gap-1 px-3 pb-3">
                <div className={cn("flex items-center rounded-xl", optimisticReaction && "bg-muted", optimisticReaction && REACTION_COLORS[optimisticReaction])}>
                    <Button type="button" variant="ghost" size="sm" className={cn("gap-1.5 rounded-xl rounded-r-none px-3", optimisticReaction && REACTION_COLORS[optimisticReaction])}
                        disabled={!canInteract} title={disabledNote} aria-pressed={!!optimisticReaction} data-guest-reason="react to posts"
                        onClick={() => react(optimisticReaction ?? "like")}>
                        <ReactionIcon type={optimisticReaction ?? "like"} className={optimisticReaction ? undefined : "text-current"} />
                        {optimisticReaction ? REACTION_LABELS[optimisticReaction] : "Like"}
                    </Button>
                    <LazyDropdownMenu contentProps={{ align: "start", side: "top", className: "flex gap-1 p-1.5" }}
                        trigger={
                            <Button type="button" variant="ghost" size="icon" className="h-9 w-7 rounded-xl rounded-l-none" disabled={!canInteract} aria-label="Choose a reaction" data-guest-reason="react to posts">
                                <ChevronUp className="h-4 w-4" aria-hidden="true" />
                            </Button>
                        }
                        items={({ DropdownMenuItem: Item }) => REACTION_TYPES.map((type) => (
                            <Item key={type} onSelect={() => react(type)}
                                className={cn("flex-col gap-1 px-2.5 py-2 text-xs", optimisticReaction === type && "bg-accent")} aria-label={REACTION_LABELS[type]}>
                                <ReactionIcon type={type} className="h-6 w-6" />
                                {REACTION_LABELS[type]}
                            </Item>
                        ))} />
                </div>
                <Button type="button" variant="ghost" size="sm" className="gap-1.5 rounded-xl px-3" onClick={openComments} aria-expanded={open} aria-controls={`comments-${postId}`}
                    data-guest-ok={guest ? "" : undefined}>
                    <MessageSquareText className="h-4 w-4" aria-hidden="true" /> Comment
                    {commentCount > 0 && <span className="tabular text-muted-foreground"><span className="sr-only">, </span>{commentCount}<span className="sr-only"> so far</span></span>}
                </Button>
                <Button type="button" variant="ghost" size="sm" className="gap-1.5 rounded-xl px-3" disabled={!canInteract || !repostOriginal} title={disabledNote} data-guest-reason="share posts with your connections"
                    onClick={() => setReposting(true)}>
                    <Share2 className="h-4 w-4" aria-hidden="true" /> Share
                    {repostCount > 0 && <span className="tabular text-muted-foreground"><span className="sr-only">, shared </span>{repostCount}<span className="sr-only"> times</span></span>}
                </Button>
                {reactionTotal > 0 && (
                    <span className="ml-auto flex items-center gap-1 pr-2 text-xs text-muted-foreground">
                        {topReactions.map((type) => <ReactionIcon key={type} type={type} className="h-3.5 w-3.5" />)}
                        <span className="tabular">{reactionTotal}</span>
                        <span className="sr-only">reaction{reactionTotal === 1 ? "" : "s"}</span>
                    </span>
                )}
            </div>

            {open && (
                <div id={`comments-${postId}`} className="space-y-3 border-t border-border/70 px-5 py-4">
                    {guest ? (
                        <Button type="button" variant="outline" size="sm" className="rounded-xl" data-guest-reason="join the conversation">
                            <MessageSquareText className="mr-1.5 h-4 w-4" aria-hidden="true" />Sign in to comment
                        </Button>
                    ) : canInteract
                        ? <CommentForm postId={postId} viewer={viewer} inputRef={inputRef} />
                        : <p className="text-xs text-muted-foreground">You can comment once career services verifies your account.</p>}
                    {comments.length === 0 && <p className="text-sm text-muted-foreground">No comments yet.</p>}
                    <ul className="space-y-3">
                        {comments.map((comment) => (
                            <li key={comment.id} className="flex gap-2">
                                <UserAvatar firstName={comment.author.firstName} lastName={comment.author.lastName} photoUrl={comment.author.photoUrl} className="mt-0.5 h-9 w-9" />
                                <div className="min-w-0 flex-1 rounded-2xl rounded-tl-md bg-muted px-4 py-2.5">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <Link href={`/u/${comment.author.slug}`} className="text-sm font-semibold underline-offset-2 hover:underline">{comment.author.name}</Link>
                                            {comment.author.headline && <p className="truncate text-xs text-muted-foreground">{comment.author.headline}</p>}
                                        </div>
                                        <div className="flex items-center gap-1">
                                            <time className="text-xs text-muted-foreground" title={comment.fullTime}>{comment.timeAgo}</time>
                                            {!guest && <CommentMenu comment={comment}
                                                canDelete={[comment.author.id, postAuthorId].includes(viewer.id) || viewer.role === "admin"}
                                                canReport={comment.author.id !== viewer.id} />}
                                        </div>
                                    </div>
                                    <RichText text={comment.body} className="mt-1" />
                                </div>
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            {repostOriginal && (
                <Dialog open={reposting} onOpenChange={setReposting}>
                    <DialogContent className="sm:max-w-lg">
                        <DialogHeader>
                            <DialogTitle>Share this post</DialogTitle>
                            <DialogDescription>Pass it on to your connections, with your own thoughts if you like.</DialogDescription>
                        </DialogHeader>
                        {reposting && <RepostForm postId={postId} original={repostOriginal} close={() => setReposting(false)} />}
                    </DialogContent>
                </Dialog>
            )}
        </div>
    );
}

export default PostInteractions;
