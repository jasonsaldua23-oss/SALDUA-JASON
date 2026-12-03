"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Ellipsis, Flag, Link2, Trash2 } from "lucide-react";
import SubmitButton from "@/components/forms/SubmitButton";
import { useSaveForm } from "@/components/forms/useSaveForm";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import LazyDropdownMenu from "@/components/ui/lazy-dropdown-menu";
import { deletePostAction } from "@/lib/actions/feed";
import ReportDialog from "./ReportDialog";

const DeletePostForm = ({ postId, close, afterDelete }: { postId: number, close: () => void, afterDelete?: string }) => {
    const router = useRouter();
    const [, formAction] = useSaveForm(deletePostAction.bind(null, postId), () => {
        close();
        if (afterDelete) router.push(afterDelete);
    });
    return (
        <form action={formAction} className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={close}>Keep it</Button>
            <SubmitButton variant="destructive" pendingText="Deleting…">Delete post</SubmitButton>
        </form>
    );
}

// "…" menu on a post: copy link, delete (author or career services), report (everyone else)
const PostMenu = ({ postId, canDelete, canReport, afterDelete }: { postId: number, canDelete: boolean, canReport: boolean, afterDelete?: string }) => {
    const [reporting, setReporting] = useState(false);
    const [deleting, setDeleting] = useState(false);

    const copyLink = async () => {
        await navigator.clipboard.writeText(`${window.location.origin}/posts/${postId}`);
        toast.success("Link copied.");
    }

    return (
        <>
            <LazyDropdownMenu contentProps={{ align: "end" }}
                trigger={
                    <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0" aria-label="More options for this post">
                        <Ellipsis className="h-5 w-5" aria-hidden="true" />
                    </Button>
                }
                items={({ DropdownMenuItem: Item }) => <>
                    <Item onSelect={copyLink}><Link2 className="h-4 w-4" aria-hidden="true" /> Copy link to post</Item>
                    {canDelete && <Item onSelect={() => setDeleting(true)}><Trash2 className="h-4 w-4" aria-hidden="true" /> Delete post</Item>}
                    {canReport && <Item onSelect={() => setReporting(true)}><Flag className="h-4 w-4" aria-hidden="true" /> Report post</Item>}
                </>} />

            {canReport && <ReportDialog target="post" id={postId} open={reporting} onOpenChange={setReporting} />}
            <Dialog open={deleting} onOpenChange={setDeleting}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Delete this post?</DialogTitle>
                        <DialogDescription>Its reactions and comments are removed too. This cannot be undone.</DialogDescription>
                    </DialogHeader>
                    {deleting && <DeletePostForm postId={postId} close={() => setDeleting(false)} afterDelete={afterDelete} />}
                </DialogContent>
            </Dialog>
        </>
    );
}

export default PostMenu;
