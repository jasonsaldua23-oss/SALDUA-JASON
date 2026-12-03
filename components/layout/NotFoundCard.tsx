import Link from "next/link";
import { MapPinOff } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

// "Not found" inside the signed-in app (a hidden profile, a removed job, a private section).
// Returned directly by pages under a loading.tsx boundary so Next.js 14.2 never throws React error #310
// when notFound() fires after a loading skeleton has started streaming.
const NotFoundCard = () => (
    <Card className="mx-auto w-full max-w-md">
        <EmptyState icon={MapPinOff} title="Page not found"
            action={<Button asChild><Link href="/">Go to Home</Link></Button>}>
            The page you are looking for does not exist, has moved, or is not open to you.
        </EmptyState>
    </Card>
);

export default NotFoundCard;
