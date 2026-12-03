import Link from "next/link";
import { Clock, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import type { IUser } from "@/models/user.model";

// reminds people who are not verified yet why some things are locked
const VerificationBanner = ({ user }: { user: IUser }) => {
    if (user.status !== "pending" && user.status !== "rejected") return null;
    const rejected = user.status === "rejected";

    return (
        <div className="mx-auto w-full max-w-6xl px-4 pt-4 lg:px-6">
            <div role="status" className={cn("rounded-xl border", rejected ? "border-unmet/30 bg-unmet/5" : "border-gold/50 bg-gold/10")}>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm">
                    {rejected
                        ? <TriangleAlert className="h-4 w-4 shrink-0 text-unmet" aria-hidden="true" />
                        : <Clock className="h-4 w-4 shrink-0 text-unknown" aria-hidden="true" />}
                    <p className="flex-1">
                        {rejected
                            ? "Career services could not verify your account yet. Check their note and send your details again."
                            : "Career services is checking your details. Until then you can look around, but not post, message or apply."}
                    </p>
                    <Link href="/pending" className="font-semibold text-primary underline-offset-2 hover:underline">
                        {rejected ? "See what to correct" : "View status"}
                    </Link>
                </div>
            </div>
        </div>
    );
}

export default VerificationBanner;
