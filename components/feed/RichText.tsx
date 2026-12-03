import { cn } from "@/lib/utils";

// Text with line breaks kept and web addresses turned into links (React escapes everything else).
const RichText = ({ text, className }: { text: string, className?: string }) => (
    <p className={cn("whitespace-pre-line break-words text-sm leading-relaxed", className)}>
        {text.split(/(https?:\/\/[^\s]+)/g).map((part, i) =>
            /^https?:\/\//.test(part)
                ? <a key={i} href={part} target="_blank" rel="noopener noreferrer nofollow" className="font-medium text-primary underline-offset-2 hover:underline">{part}</a>
                : part)}
    </p>
);

export default RichText;
