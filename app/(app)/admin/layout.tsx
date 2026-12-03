import AdminNav from "@/components/admin/AdminNav";
import { requireAdmin } from "@/lib/auth/guards";
import { countOpenReports, countPendingVerifications } from "@/models/admin.model";
import { countPendingEvidence } from "@/models/evidence.model";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
    await requireAdmin();
    // what is waiting on each review page, shown beside its link
    const [verifications, evidence, reports] = await Promise.all([
        countPendingVerifications(), countPendingEvidence(), countOpenReports(),
    ]);
    const counts = {
        "/admin/verifications": verifications,
        "/admin/evidence": evidence,
        "/admin/reports": reports,
    };

    return (
        // grid-cols-1 and min-w-0 keep the scrolling link row from widening the page on phones
        <div className="grid grid-cols-1 gap-4 md:grid-cols-[13.5rem_minmax(0,1fr)] md:gap-8">
            <AdminNav counts={counts} />
            <div className="min-w-0">{children}</div>
        </div>
    );
}
