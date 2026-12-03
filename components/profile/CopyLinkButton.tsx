"use client";
import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";

// shows the full profile address for wherever the app is running, with a copy button
const CopyLinkButton = ({ path }: { path: string }) => {
    const [url, setUrl] = useState(path);
    const [copied, setCopied] = useState(false);

    useEffect(() => setUrl(`${window.location.origin}${path}`), [path]);

    const copy = async () => {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    }

    return (
        <div className="space-y-2">
            <p className="break-all text-sm text-muted-foreground">{url}</p>
            <Button type="button" variant="outline" size="sm" onClick={copy}>
                {copied ? <Check className="mr-1.5 h-4 w-4" aria-hidden="true" /> : <Copy className="mr-1.5 h-4 w-4" aria-hidden="true" />}
                {copied ? "Copied" : "Copy link"}
            </Button>
            <span className="sr-only" role="status">{copied ? "Profile link copied" : ""}</span>
        </div>
    );
}

export default CopyLinkButton;
