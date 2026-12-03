import { logoutAction } from "@/lib/actions/auth";

// for pages outside the main app, where the account menu is not shown
const SignOutLink = ({ label = "Sign out" }: { label?: string }) => (
    <form action={logoutAction} className="mt-6 text-center">
        <button type="submit" className="text-sm font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
            {label}
        </button>
    </form>
);

export default SignOutLink;
