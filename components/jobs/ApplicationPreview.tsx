import { SKILL_LEVELS } from "@/lib/constants";
import { formatMonth } from "@/lib/months";
import type { ApplicationSnapshot } from "@/models/job.model";

// what an application shares with the employer (shown before applying, and to the employer)
const ApplicationPreview = ({ snapshot }: { snapshot: ApplicationSnapshot }) => (
    <dl className="space-y-3 text-sm">
        <div>
            <dt className="font-semibold">{snapshot.name}</dt>
            <dd className="text-muted-foreground">{[snapshot.headline, snapshot.location].filter(Boolean).join(" · ")}</dd>
            <dd className="text-muted-foreground">{snapshot.email}</dd>
        </div>
        {snapshot.program && (
            <div><dt className="font-medium">Education</dt><dd>{snapshot.program}{snapshot.school ? `, ${snapshot.school}` : ""}, graduated {snapshot.gradYear}</dd></div>
        )}
        <div>
            <dt className="font-medium">Work history</dt>
            {snapshot.experience.length === 0 ? <dd className="text-muted-foreground">None listed</dd> : snapshot.experience.map((job, i) => (
                <dd key={i}>{job.title}, {job.company} <span className="text-muted-foreground">({formatMonth(job.startMonth)} – {job.endMonth ? formatMonth(job.endMonth) : "present"}, {job.careerArea})</span></dd>
            ))}
        </div>
        <div>
            <dt className="font-medium">Skills</dt>
            <dd>{snapshot.skills.length ? snapshot.skills.map((skill) => `${skill.name} (${SKILL_LEVELS[skill.level]})`).join(", ") : <span className="text-muted-foreground">None listed</span>}</dd>
        </div>
        <div>
            <dt className="font-medium">Certificates and licences</dt>
            <dd>{snapshot.certifications.length
                ? snapshot.certifications.map((cert) => `${cert.name}${cert.checked ? " (checked by career services)" : ""}`).join(", ")
                : <span className="text-muted-foreground">None listed</span>}</dd>
        </div>
        <div>
            <dt className="font-medium">Match</dt>
            <dd>{snapshot.match.score}%{snapshot.match.upTo > snapshot.match.score && ` (up to ${snapshot.match.upTo}%)`} · {snapshot.match.summary}</dd>
            <dd className="text-muted-foreground">{snapshot.match.parts.map((part) => `${part.label} ${Math.round(part.points * part.earned)}/${Math.round(part.points)}`).join(" · ")}</dd>
        </div>
    </dl>
);

export default ApplicationPreview;
