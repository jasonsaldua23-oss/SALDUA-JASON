import Link from "next/link";
import { MapPinOff } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import EmptyState from "@/components/EmptyState";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function NotFound() {
    return (
        <main id="main" className="flex flex-1 flex-col items-center px-4 py-10">
            <Logo className="mb-8" />
            <Card className="w-full max-w-md">
                <EmptyState icon={MapPinOff} title="Page not found"
                    action={<Button asChild><Link href="/">Go to Home</Link></Button>}>
                    The page you are looking for does not exist or has moved.
                </EmptyState>
            </Card>
        </main>
    );
}
