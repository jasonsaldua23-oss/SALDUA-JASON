import { redirect } from "next/navigation";

// an employer's jobs now live on the Hiring dashboard (the app layout keeps everyone else out)
export default function PostedJobsPage() {
    redirect("/hiring");
}
