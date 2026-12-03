"use client";
import { useRef } from "react";
import { SendHorizontal } from "lucide-react";
import SubmitButton from "@/components/forms/SubmitButton";
import { useSaveForm } from "@/components/forms/useSaveForm";
import type { FormState } from "@/lib/forms";
import { typingAction } from "@/lib/actions/messaging";

// Enter sends, Shift+Enter starts a new line. In an open conversation, writing tells the other person "typing…"
// (at most every few seconds, and only when both have read receipts on; the server checks).
const MessageComposer = ({ action, recipientName, conversationId }: {
    action: (state: FormState, formData: FormData) => Promise<FormState>, recipientName: string, conversationId?: number,
}) => {
    const formRef = useRef<HTMLFormElement>(null);
    const lastTyping = useRef(0);
    const [state, formAction] = useSaveForm(action, () => { formRef.current?.reset(); lastTyping.current = 0; });
    const error = state.errors?.body?.[0] ?? (state.ok ? undefined : state.message);

    const onInput = () => {
        if (!conversationId || Date.now() - lastTyping.current < 3000) return;
        lastTyping.current = Date.now();
        void typingAction(conversationId).catch(() => {});
    }

    const onKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            formRef.current?.requestSubmit();
        }
    }

    return (
        <form ref={formRef} action={formAction} className="border-t p-3" noValidate>
            {error && <p id="message-error" role="alert" className="mb-2 text-xs font-medium text-destructive">{error}</p>}
            <div className="flex items-end gap-2">
                <label htmlFor="message-body" className="sr-only">Write a message to {recipientName}</label>
                <textarea id="message-body" name="body" rows={2} maxLength={2000} onKeyDown={onKeyDown} onInput={onInput} placeholder="Write a message…" autoFocus
                    className="max-h-40 min-h-[2.75rem] flex-1 resize-y rounded-2xl border border-input bg-card px-4 py-2.5 text-sm placeholder:text-muted-foreground"
                    aria-invalid={error ? true : undefined} aria-describedby={error ? "message-error" : undefined} />
                <SubmitButton size="icon" className="h-11 w-11 shrink-0" aria-label="Send">
                    <SendHorizontal className="h-5 w-5" aria-hidden="true" />
                </SubmitButton>
            </div>
            <p className="mt-1 hidden text-xs text-muted-foreground sm:block">Enter to send · Shift+Enter for a new line</p>
        </form>
    );
}

export default MessageComposer;
