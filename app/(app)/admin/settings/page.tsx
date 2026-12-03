import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck, Snowflake } from "lucide-react";
import { MatchWeightsForm } from "@/components/admin/CatalogueForms";
import TwoFactorPolicyForm from "@/components/admin/TwoFactorPolicyForm";
import PageHeader from "@/components/layout/PageHeader";
import ActionButton from "@/components/forms/ActionButton";
import { setWeightsFrozenAction } from "@/lib/actions/evaluation";
import { requireAdmin } from "@/lib/auth/guards";
import { getTwoFactorPolicy } from "@/lib/auth/two-factor";
import { dayLabel } from "@/lib/relative-time";
import { countCases, weightsFrozenAt } from "@/models/evaluation.model";
import { loadMatchWeights } from "@/models/job.model";

export const metadata: Metadata = { title: "Match settings" };

const PARTS = [["skills", "Skills"], ["cred", "Certificates and licences"], ["exp", "Experience"], ["pref", "Preferences"]] as const;

export default async function AdminSettingsPage() {
    await requireAdmin();
    const [frozen, weights, cases, twoFactorPolicy] = await Promise.all([
        weightsFrozenAt(), loadMatchWeights(), countCases(), getTwoFactorPolicy(),
    ]);

    return (
        <div className="space-y-4">
            <PageHeader id="settings-heading" className="mb-2" title="Match weights"
                description="How much each part counts in every job match. Changing them changes every score straight away; applications keep the score they had when sent." />
            <section aria-labelledby="settings-heading" className="rounded-2xl border bg-card p-5">
                <p className="mb-4 text-sm text-muted-foreground">
                    The proposal&apos;s defaults are skills 50, certificates and licences 20, experience 20 and preferences 10.
                </p>
                {frozen ? (
                    <dl className="grid max-w-xl grid-cols-2 gap-3 sm:grid-cols-4">
                        {PARTS.map(([key, label]) => (
                            <div key={key} className="rounded-md bg-muted p-3">
                                <dt className="text-xs text-muted-foreground">{label}</dt>
                                <dd className="tabular text-2xl font-bold">{weights[key]}</dd>
                            </div>
                        ))}
                    </dl>
                ) : (
                    <MatchWeightsForm weights={weights} />
                )}
            </section>

            <section aria-labelledby="freeze-heading" className="rounded-2xl border bg-card p-5">
                <h2 id="freeze-heading" className="flex items-center gap-2 font-semibold"><Snowflake className="h-4 w-4 text-primary" aria-hidden="true" />Freeze for the evaluation</h2>
                <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
                    The <Link href="/admin/evaluation" className="font-medium text-primary underline-offset-2 hover:underline">evaluation</Link> compares
                    Skillbridge with a baseline. Freezing keeps the weights from changing, so every case is scored by the same method.
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                    {frozen ? (
                        <>
                            <span>Frozen since <strong>{dayLabel(frozen)}</strong>.</span>
                            {cases === 0
                                ? <ActionButton action={setWeightsFrozenAction.bind(null, false)} variant="outline" pendingText="Unfreezing…">Unfreeze</ActionButton>
                                : <span className="text-muted-foreground">{cases} case{cases === 1 ? " was" : "s were"} made with these weights, so they stay frozen.</span>}
                        </>
                    ) : (
                        <ActionButton action={setWeightsFrozenAction.bind(null, true)} pendingText="Freezing…">Freeze the weights</ActionButton>
                    )}
                </div>
            </section>

            <section aria-labelledby="two-factor-heading" className="rounded-2xl border bg-card p-5">
                <h2 id="two-factor-heading" className="flex items-center gap-2 font-semibold">
                    <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />Two-step sign-in (2FA)
                </h2>
                <p className="mb-4 mt-1 max-w-3xl text-sm text-muted-foreground">
                    Choose whether accounts need a 6-digit emailed sign-in code on untrusted devices, or let each member decide in their Settings.
                </p>
                <div className="max-w-xl">
                    <TwoFactorPolicyForm currentPolicy={twoFactorPolicy} />
                </div>
            </section>
        </div>
    );
}
