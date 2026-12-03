"use client";
import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";

const OPTIONS = [
    { value: "light", label: "Light", icon: Sun },
    { value: "dark", label: "Dark", icon: Moon },
    { value: "system", label: "Match my device", icon: Monitor },
] as const;

// Settings → Appearance. The choice is kept in this browser; it does not follow you to other devices.
const ThemeChoice = () => {
    const { theme, setTheme } = useTheme();
    // the saved choice is only known in the browser, so nothing is marked until then
    const [mounted, setMounted] = useState(false);
    useEffect(() => setMounted(true), []);

    return (
        <fieldset>
            <legend className="sr-only">Colour theme</legend>
            <div className="grid gap-2 sm:grid-cols-3">
                {OPTIONS.map(({ value, label, icon: Icon }) => (
                    <label key={value} className={cn(
                        "flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2.5 text-sm transition-colors hover:bg-accent",
                        "has-[:checked]:border-primary has-[:checked]:bg-secondary has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                    )}>
                        <input type="radio" name="theme" value={value} checked={mounted && theme === value} onChange={() => setTheme(value)} className="sr-only" />
                        <Icon className="h-4 w-4 text-primary" aria-hidden="true" />{label}
                    </label>
                ))}
            </div>
        </fieldset>
    );
}

export default ThemeChoice;
