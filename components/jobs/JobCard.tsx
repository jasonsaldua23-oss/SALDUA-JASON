import Link from "next/link";
import { Building2 } from "lucide-react";
import type { MatchResult } from "@/lib/matching";
import { timeAgo } from "@/lib/relative-time";
import { JOB_TYPES, WORK_MODES, isJobOpen, type IJob } from "@/models/job.model";
import MatchBadge from "./MatchBadge";

export const formatDate = (date: string) =>
    new Date(`${date}T00:00:00`).toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" });

// one job in a list: title, organization, place, type, and the viewer's match
const JobCard = ({ job, match, reason, extra }: { job: IJob, match?: MatchResult, reason?: string, extra?: React.ReactNode }) => (
    <article aria-label={`${job.title} at ${job.orgName}`} className="flex gap-3 py-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-secondary text-primary">
            <Building2 className="h-6 w-6" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-start justify-between gap-2">
                <h3 className="font-semibold leading-snug">
                    <Link href={`/jobs/${job.id}`} className="text-primary underline-offset-2 hover:underline">{job.title}</Link>
                </h3>
                {match && <MatchBadge score={match.score} missingRequired={match.missingRequired.length > 0} />}
            </div>
            <p className="text-sm">{job.orgName}</p>
            <p className="text-sm text-muted-foreground">
                {[job.location || job.region, WORK_MODES[job.workMode], JOB_TYPES[job.jobType]].join(" · ")}
            </p>
            {reason && <p className="mt-1 text-xs font-medium text-primary">{reason}</p>}
            {match && <p className="mt-1 text-xs text-muted-foreground">{match.summary}</p>}
            <p className="mt-1 text-xs text-muted-foreground">
                Posted {timeAgo(job.createdAt)}
                {job.closesOn && isJobOpen(job) && ` · Closes ${formatDate(job.closesOn)}`}
                {!isJobOpen(job) && " · No longer accepting applications"}
            </p>
            {extra && <div className="mt-2 flex flex-wrap gap-2">{extra}</div>}
        </div>
    </article>
);

export default JobCard;
