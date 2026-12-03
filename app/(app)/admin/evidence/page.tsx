import type { Metadata } from "next";
import Link from "next/link";
import { FileCheck2, FileText } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import EvidenceReviewForm from "@/components/admin/EvidenceReviewForm";
import { Badge } from "@/components/ui/badge";
import { requireAdmin } from "@/lib/auth/guards";
import { formatMonth } from "@/lib/months";
import { dayLabel, timeAgo } from "@/lib/relative-time";
import { listEvidenceQueue, type EvidenceQueueItem } from "@/models/evidence.model";

export const metadata: Metadata = { title: "Proof review" };

const Details = ({ item }: { item: EvidenceQueueItem }) => (
    <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[8rem_minmax(0,1fr)]">
        <dt className="text-muted-foreground">Graduate</dt>
        <dd><Link href={`/u/${item.slug}`} className="font-medium underline-offset-2 hover:underline">{item.firstName} {item.lastName}</Link>
            {item.program && <span className="text-muted-foreground"> · {item.program}{item.gradYear ? ` ${item.gradYear}` : ""}</span>}</dd>
        <dt className="text-muted-foreground">Issuer</dt><dd>{item.issuer || "Not given"}</dd>
        <dt className="text-muted-foreground">Number</dt><dd>{item.credentialRef || "Not given"}</dd>
        <dt className="text-muted-foreground">Dates</dt>
        <dd>{[item.issuedMonth && `Issued ${formatMonth(item.issuedMonth)}`, item.expiresMonth && `Expires ${formatMonth(item.expiresMonth)}`].filter(Boolean).join(" · ") || "Not given"}</dd>
        {item.url && <><dt className="text-muted-foreground">Online record</dt><dd><a href={item.url} target="_blank" rel="noopener noreferrer" className="break-all font-medium text-primary underline-offset-2 hover:underline">{item.url}</a></dd></>}
    </dl>
);

const Proof = ({ item }: { item: EvidenceQueueItem }) => {
    const url = `/api/evidence/${item.fileId}`;
    return item.mime === "application/pdf" ? (
        <a href={url} className="inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-sm font-medium hover:bg-accent" download>
            <FileText className="h-4 w-4 text-primary" aria-hidden="true" />Download the PDF ({Math.max(1, Math.round(item.size / 1024))} KB)
        </a>
    ) : (
        <a href={url} target="_blank" rel="noopener noreferrer" className="block w-fit">
            {/* eslint-disable-next-line @next/next/no-img-element -- a private file served by the app, not a static asset */}
            <img src={url} alt={`Proof of ${item.credentialName} from ${item.firstName} ${item.lastName}`} className="max-h-72 rounded-md border object-contain" />
            <span className="sr-only">(opens full size in a new tab)</span>
        </a>
    );
}

// Career services checks each uploaded proof against the details the graduate gave.
export default async function EvidencePage() {
    await requireAdmin();
    const [pending, decided] = await Promise.all([listEvidenceQueue("pending"), listEvidenceQueue("decided")]);

    return (
        <div className="space-y-4">
            <section aria-labelledby="evidence-heading" className="rounded-2xl border bg-card p-5">
                <h1 id="evidence-heading" className="page-title">Proof review <span className="tabular text-base font-normal text-muted-foreground">{pending.length} waiting</span></h1>
                <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
                    Graduates attach a photo or PDF of a certificate or licence. Check that the name, issuer, number and dates match, and look the licence up with the
                    issuer when you can (for example the PRC or TESDA online verification). Approved items show &ldquo;Checked by career services&rdquo; on the profile and in applications.
                </p>
            </section>

            {pending.length === 0 ? (
                <div className="rounded-2xl border bg-card"><EmptyState icon={FileCheck2} title="Nothing waiting">New proofs will appear here.</EmptyState></div>
            ) : (
                <ul aria-label="Proofs waiting for review" className="space-y-4">
                    {pending.map((item) => (
                        <li key={item.certificationId} className="grid grid-cols-1 gap-4 rounded-2xl border bg-card p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                            <div className="min-w-0 space-y-3">
                                <div>
                                    <h2 className="font-semibold">{item.credentialName}</h2>
                                    <p className="text-xs text-muted-foreground">Sent {timeAgo(item.createdAt)}</p>
                                </div>
                                <Details item={item} />
                                <EvidenceReviewForm certificationId={item.certificationId} label={`${item.credentialName} (${item.firstName} ${item.lastName})`} />
                            </div>
                            <div className="min-w-0"><Proof item={item} /></div>
                        </li>
                    ))}
                </ul>
            )}

            {decided.length > 0 && (
                <details className="rounded-2xl border bg-card p-5">
                    <summary className="cursor-pointer font-semibold">Recently decided ({decided.length})</summary>
                    <ul className="mt-3 divide-y text-sm">
                        {decided.map((item) => (
                            <li key={item.certificationId} className="flex flex-wrap items-center justify-between gap-2 py-2">
                                <span><span className="font-medium">{item.credentialName}</span> · {item.firstName} {item.lastName}</span>
                                <span className="flex items-center gap-2 text-muted-foreground">
                                    <Badge variant={item.status === "approved" ? "secondary" : "outline"} className="font-normal">{item.status === "approved" ? "Approved" : "Returned"}</Badge>
                                    {item.reviewedAt && dayLabel(item.reviewedAt)}
                                </span>
                            </li>
                        ))}
                    </ul>
                </details>
            )}
        </div>
    );
}
