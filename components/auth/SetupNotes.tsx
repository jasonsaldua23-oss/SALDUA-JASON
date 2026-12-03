import { Clock, Lock } from "lucide-react";
import { cn } from "@/lib/utils";

// The two things people ask while giving their details: who sees them, and what happens after.
const SetupNotes = ({ role, className }: { role: "alumni" | "employer", className?: string }) => {
    const notes = role === "alumni"
        ? [
            { icon: Lock, text: "Only you and career services see your date of birth, mobile number and work." },
            { icon: Clock, text: "You can look around as soon as you finish. Career services verifies you, usually within two working days." },
        ]
        : [
            { icon: Clock, text: "Career services checks every organization, usually within two working days. Your jobs go live once you are verified." },
        ];

    return (
        <ul className={cn("space-y-3 text-sm text-muted-foreground", className)}>
            {notes.map(({ icon: Icon, text }) => (
                <li key={text} className="flex gap-3">
                    <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{text}</span>
                </li>
            ))}
        </ul>
    );
}

export default SetupNotes;
