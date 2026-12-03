"use client";
import { useEffect, useRef, useState } from "react";
import { ImageIcon, Link2, X } from "lucide-react";
import UserAvatar from "@/components/UserAvatar";
import FormField from "@/components/forms/FormField";
import FormMessage from "@/components/forms/FormMessage";
import SubmitButton from "@/components/forms/SubmitButton";
import { useSaveForm } from "@/components/forms/useSaveForm";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { createPostAction } from "@/lib/actions/feed";
import { POST_MAX_LENGTH } from "@/lib/constants";

type Author = { firstName: string, lastName: string, photoUrl: string | null };

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

const ComposerForm = ({ author, close }: { author: Author, close: () => void }) => {
    const [state, formAction] = useSaveForm(createPostAction, close);
    const [text, setText] = useState(state.values?.body ?? "");
    const [preview, setPreview] = useState<string | null>(null);
    const [imageError, setImageError] = useState<string>();
    const [showLink, setShowLink] = useState(!!state.values?.linkUrl);
    const fileRef = useRef<HTMLInputElement>(null);
    const e = state.errors ?? {};

    useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
    // React resets uncontrolled file inputs on server-action submission; clear the local preview so UI stays accurate
    useEffect(() => {
        if (!state.ok && (state.errors || state.message)) setPreview(null);
    }, [state]);

    const chooseImage = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;
        if (file.size > MAX_IMAGE_BYTES) {
            setImageError("Use an image of 4 MB or less.");
            event.target.value = "";
            return;
        }
        setImageError(undefined);
        setPreview(URL.createObjectURL(file));
    }

    const removeImage = () => {
        if (fileRef.current) fileRef.current.value = "";
        setPreview(null);
    }

    return (
        <form action={formAction} className="space-y-3" noValidate>
            <div className="flex items-center gap-3">
                <UserAvatar firstName={author.firstName} lastName={author.lastName} photoUrl={author.photoUrl} className="h-11 w-11 text-sm" />
                <p className="font-semibold">{author.firstName} {author.lastName}</p>
            </div>
            <FormMessage message={state.ok ? undefined : state.message} />
            <label htmlFor="post-body" className="sr-only">What would you like to share?</label>
            <textarea id="post-body" name="body" rows={6} maxLength={POST_MAX_LENGTH} value={text} onChange={(event) => setText(event.target.value)}
                placeholder="Share an update, a job lead, a question for fellow graduates…" autoFocus
                className="w-full resize-y rounded-md border-0 bg-transparent p-1 text-base placeholder:text-muted-foreground focus-visible:ring-2"
                aria-invalid={e.body ? true : undefined} aria-describedby={e.body ? "post-body-error" : "post-body-count"} />
            {e.body && <p id="post-body-error" className="text-xs font-medium text-destructive">{e.body[0]}</p>}
            <p id="post-body-count" className="text-right text-xs text-muted-foreground tabular">{text.length.toLocaleString("en")} / {POST_MAX_LENGTH.toLocaleString("en")}</p>

            {preview && (
                <div className="relative overflow-hidden rounded-md border">
                    {/* eslint-disable-next-line @next/next/no-img-element -- a local preview of the chosen file */}
                    <img src={preview} alt="Photo to share" width={800} height={600} className="h-auto max-h-72 w-full object-contain" />
                    <Button type="button" size="icon" variant="secondary" className="absolute right-2 top-2 h-8 w-8" onClick={removeImage} aria-label="Remove photo">
                        <X className="h-4 w-4" aria-hidden="true" />
                    </Button>
                </div>
            )}
            {(imageError || e.image) && <p className="text-xs font-medium text-destructive">{imageError ?? e.image?.[0]}</p>}
            {showLink && (
                <FormField id="linkUrl" label="Link" type="url" placeholder="https://" defaultValue={state.values?.linkUrl} errors={e.linkUrl} />
            )}

            <input ref={fileRef} id="post-image" name="image" type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={chooseImage} tabIndex={-1} />
            <div className="flex items-center justify-between gap-2 border-t pt-3">
                <div className="flex gap-1">
                    <Button type="button" variant="ghost" size="sm" onClick={() => fileRef.current?.click()} className="gap-1.5">
                        <ImageIcon className="h-4 w-4 text-met" aria-hidden="true" /> Photo
                    </Button>
                    <Button type="button" variant="ghost" size="sm" onClick={() => setShowLink(!showLink)} className="gap-1.5" aria-pressed={showLink}>
                        <Link2 className="h-4 w-4 text-primary" aria-hidden="true" /> Link
                    </Button>
                </div>
                <SubmitButton pendingText="Posting…">Post</SubmitButton>
            </div>
        </form>
    );
}

// the "Share an update" box at the top of the community feed
const PostComposer = ({ author, canPost }: { author: Author, canPost: boolean }) => {
    const [open, setOpen] = useState(false);

    return (
        <div className="rounded-2xl border bg-card p-4">
            <div className="flex items-center gap-3">
                <UserAvatar firstName={author.firstName} lastName={author.lastName} photoUrl={author.photoUrl} className="h-10 w-10" />
                <button type="button" onClick={() => setOpen(true)} disabled={!canPost}
                    className="flex h-11 flex-1 items-center rounded-lg border border-input bg-card px-4 text-left text-sm text-muted-foreground transition-colors hover:border-primary/50 hover:bg-accent disabled:cursor-not-allowed disabled:opacity-60">
                    Share an update
                    <span aria-hidden="true" className="hidden sm:inline">: a win, a job lead or a question</span>
                </button>
            </div>
            {!canPost && <p className="mt-2 text-xs text-muted-foreground">You can post once career services verifies your account.</p>}
            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
                    <DialogHeader>
                        <DialogTitle>Share with the community</DialogTitle>
                        <DialogDescription className="sr-only">Write a post for the Skillbridge community</DialogDescription>
                    </DialogHeader>
                    {open && <ComposerForm author={author} close={() => setOpen(false)} />}
                </DialogContent>
            </Dialog>
        </div>
    );
}

export default PostComposer;
