"use client";
import FormField, { describedByFor } from "@/components/forms/FormField";
import PasswordInput from "@/components/forms/PasswordInput";
import { PASSWORD_MIN_LENGTH } from "@/lib/auth/policy";

// "new password" + "type it again", shared by password reset and change password
const NewPasswordFields = ({ errors = {} }: { errors?: Record<string, string[] | undefined> }) => {
    const hint = `At least ${PASSWORD_MIN_LENGTH} characters, with a letter and a number.`;
    return (
        <>
            <FormField id="password" label="New password" errors={errors.password} hint={hint}>
                <PasswordInput id="password" autoComplete="new-password" required invalid={!!errors.password}
                    describedBy={describedByFor("password", errors.password, hint)} />
            </FormField>
            <FormField id="confirmPassword" label="Type the new password again" errors={errors.confirmPassword}>
                <PasswordInput id="confirmPassword" autoComplete="new-password" required invalid={!!errors.confirmPassword}
                    describedBy={describedByFor("confirmPassword", errors.confirmPassword)} />
            </FormField>
        </>
    );
}

export default NewPasswordFields;
