"use client";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";

// disabled with a spinner while the form is sending, so it cannot be sent twice
const SubmitButton = ({ children, pendingText, ...props }: ButtonProps & { pendingText?: string }) => {
    const { pending } = useFormStatus();

    return (
        <Button type="submit" disabled={pending || props.disabled} aria-disabled={pending} {...props}>
            {pending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
            {pending ? pendingText ?? children : children}
        </Button>
    );
}

export default SubmitButton;
