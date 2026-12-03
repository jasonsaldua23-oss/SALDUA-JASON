"use client";
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { inputClass } from "./FormField";

const PasswordInput = ({ id, invalid, describedBy, className, ...props }: {
    id: string,
    invalid?: boolean,
    describedBy?: string,
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "type" | "id">) => {
    const [visible, setVisible] = useState(false);

    return (
        <div className="relative">
            <input
                id={id}
                name={id}
                type={visible ? "text" : "password"}
                className={cn(inputClass, "pr-11", className)}
                aria-invalid={invalid || undefined}
                aria-describedby={describedBy}
                {...props}
            />
            <button
                type="button"
                onClick={() => setVisible(!visible)}
                className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-md text-muted-foreground hover:text-foreground"
                aria-label={visible ? "Hide password" : "Show password"}
                aria-controls={id}
                aria-pressed={visible}
            >
                {visible ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
            </button>
        </div>
    );
}

export default PasswordInput;
