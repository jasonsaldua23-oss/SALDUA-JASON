"use client";
import { useEffect } from "react";
import { TriangleAlert } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

// shown instead of a blank screen when a page fails to load
export default function Error({ error, reset }: { error: Error & { digest?: string }, reset: () => void }) {
    useEffect(() => {
        console.error(error);
    }, [error]);

    return (
        <main id="main" className="flex flex-1 items-start justify-center px-4 py-10">
            <Card className="w-full max-w-md">
                <EmptyState icon={TriangleAlert} title="Something went wrong"
                    action={<Button onClick={reset}>Try again</Button>}>
                    This page could not be loaded. Try again, and if it keeps happening, tell career services.
                    {error.digest && <span className="mt-2 block text-xs">Reference: {error.digest}</span>}
                </EmptyState>
            </Card>
        </main>
    );
}
