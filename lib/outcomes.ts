// Graduate outcome reports for faculty and career services (proposal: administrative reporting; skillbridge-v2
// Reports.php). Everything here is a count over verified graduates. A group smaller than MIN_GROUP, or a count
// smaller than MIN_GROUP, is hidden, so nobody can be picked out of a small batch or program.
import { EMPLOYMENT_STATUSES } from "@/lib/constants";
import { toCsv } from "@/lib/csv";
import { TOP_GAPS, buildGapReport, jobsInScope, type GapType } from "@/lib/gap-report";
import { MIN_GROUP } from "@/lib/tracer";
import { listOpenJobs, loadCandidates, loadMatchWeights, requirementsOf } from "@/models/job.model";
import { listVerifiedGraduates, type GraduateRow } from "@/models/outcomes.model";

export { MIN_GROUP };

// employed includes self-employed, as in a graduate tracer study; "related" is work related to the degree
export const EMPLOYED_STATUSES: readonly string[] = ["Employed, relevant field", "Employed, other field", "Self-employed"];
export const RELATED_STATUS = "Employed, relevant field";

// a count that is safe to show, or null when it is too small to show
export const masked = (n: number) => (n > 0 && n < MIN_GROUP ? null : n);
export const percentOf = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);

export type EmploymentGroup = {
    label: string,
    graduates: number,
    answered: number,              // graduates with an employment status
    employed: number,
    related: number,
    hidden: boolean,               // fewer than MIN_GROUP graduates answered: rates not shown
};

const employmentOf = (label: string, rows: GraduateRow[]): EmploymentGroup => {
    const answered = rows.filter((row) => row.employmentStatus);
    return {
        label,
        graduates: rows.length,
        answered: answered.length,
        employed: answered.filter((row) => EMPLOYED_STATUSES.includes(row.employmentStatus!)).length,
        related: answered.filter((row) => row.employmentStatus === RELATED_STATUS).length,
        hidden: answered.length < MIN_GROUP,
    };
}

const groupBy = (rows: GraduateRow[], key: (row: GraduateRow) => string) => {
    const groups = new Map<string, GraduateRow[]>();
    for (const row of rows) groups.set(key(row), [...(groups.get(key(row)) ?? []), row]);
    return groups;
}

export const employmentReport = (rows: GraduateRow[]) => ({
    overall: employmentOf("All verified graduates", rows),
    byBatch: Array.from(groupBy(rows, (row) => (row.gradYear ? String(row.gradYear) : "Year not given")).entries())
        .sort(([a], [b]) => (a === "Year not given" ? 1 : b === "Year not given" ? -1 : b.localeCompare(a)))
        .map(([label, group]) => employmentOf(label, group)),
    byProgram: Array.from(groupBy(rows, (row) => row.program ?? "Program not given").entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([label, group]) => employmentOf(label, group)),
});

// how many graduates fall in each group; small counts come back as null ("fewer than 5")
export const distribution = (rows: GraduateRow[], key: (row: GraduateRow) => string, order?: readonly string[]) => {
    const counts = new Map<string, number>();
    for (const row of rows) counts.set(key(row), (counts.get(key(row)) ?? 0) + 1);
    const labels = Array.from(counts.keys()).sort((a, b) => {
        const ia = order?.indexOf(a) ?? -1, ib = order?.indexOf(b) ?? -1;
        return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib) || a.localeCompare(b);
    });
    return labels.map((label) => ({ label, count: masked(counts.get(label)!) }));
}

export const statusDistribution = (rows: GraduateRow[]) =>
    distribution(rows, (row) => row.employmentStatus ?? "Not answered yet", [...EMPLOYMENT_STATUSES, "Not answered yet"]);

// Complementary (secondary) suppression: when a breakdown has exactly one small (0 < count < MIN_GROUP) group,
// subtracting every other visible group from the total would reveal that small group's exact count.
// Returns the indices of rows that must also be suppressed to prevent subtraction disclosure.
export const secondarySuppressedIndexes = <T>(
    rows: readonly T[],
    isPrimaryHidden: (row: T) => boolean,
    countOf: (row: T) => number,
): Set<number> => {
    const primaryHidden: number[] = [];
    for (let i = 0; i < rows.length; i++) {
        if (isPrimaryHidden(rows[i])) primaryHidden.push(i);
    }
    if (primaryHidden.length !== 1) return new Set();
    let smallestIndex = -1;
    let smallestCount = Infinity;
    for (let i = 0; i < rows.length; i++) {
        if (i === primaryHidden[0]) continue;
        const count = countOf(rows[i]);
        if (count > 0 && count < smallestCount) {
            smallestCount = count;
            smallestIndex = i;
        }
    }
    return smallestIndex === -1 ? new Set() : new Set([smallestIndex]);
};

export const suppressDistribution = (rows: readonly { label: string, count: number | null }[]) => {
    const secondary = secondarySuppressedIndexes(rows, (row) => row.count === null, (row) => row.count ?? 0);
    return rows.map((row, index) => (
        secondary.has(index)
            ? { label: row.label, count: null, suppressedLabel: "hidden for privacy" }
            : row
    ));
};

// ---------- most common priority gaps ----------

export type PriorityGap = { key: string, label: string, type: GapType, graduates: number };

// Each graduate's own gap report compares them with the open jobs in their career interests (or their best matches),
// so the list reflects the careers graduates want, not only the jobs they nearly qualify for. A gap counts once per
// graduate when it is among their first five. Shown only when at least MIN_GROUP graduates were compared, and only
// gaps shared by MIN_GROUP or more graduates.
export const priorityGaps = async (program?: string) => {
    const [weights, openJobs, graduates] = await Promise.all([
        loadMatchWeights(),
        listOpenJobs({}, 1000),
        listVerifiedGraduates(program),
    ]);
    const open = openJobs.map((job) => ({ job, title: job.title, requirements: requirementsOf(job) }));
    const candidates = await loadCandidates(graduates.map((graduate) => graduate.id));
    const counts = new Map<string, PriorityGap>();
    let compared = 0;
    for (const graduate of graduates) {
        const candidate = candidates.get(graduate.id);
        if (!candidate) continue;
        const report = buildGapReport(candidate, jobsInScope(candidate, open, weights), weights);
        if (report.jobs.length === 0) continue;
        compared++;
        for (const row of report.rows.slice(0, TOP_GAPS)) {
            const entry = counts.get(row.key) ?? { key: row.key, label: row.label, type: row.type, graduates: 0 };
            entry.graduates++;
            counts.set(row.key, entry);
        }
    }
    const all = Array.from(counts.values()).sort((a, b) => b.graduates - a.graduates || a.label.localeCompare(b.label));
    const rows = compared >= MIN_GROUP ? all.filter((gap) => gap.graduates >= MIN_GROUP) : [];
    return { compared, rows, hidden: all.length - rows.length, enough: compared >= MIN_GROUP };
}

// ---------- downloads (small groups left out) ----------

export const employmentCsv = (rows: GraduateRow[]) => {
    const report = employmentReport(rows);
    const lines: (string | number)[][] = [["Group", "Value", "Graduates who answered", "Employed (%)", "Employed in a related field (%)"]];
    const add = (kind: string, group: EmploymentGroup) => {
        if (!group.hidden) lines.push([kind, group.label, group.answered, percentOf(group.employed, group.answered), percentOf(group.related, group.answered)]);
    };
    add("Overall", report.overall);
    report.byBatch.forEach((group) => add("Batch", group));
    report.byProgram.forEach((group) => add("Degree program", group));
    return toCsv(lines);
}

export const gapsCsv = async (program?: string) => {
    const gaps = await priorityGaps(program);
    return toCsv([
        ["Degree program", "Gap", "Type", "Graduates with it among their top 5", "Graduates compared"],
        ...gaps.rows.map((gap) => [program ?? "All programs", gap.label, gap.type, gap.graduates, gaps.compared]),
    ]);
}
