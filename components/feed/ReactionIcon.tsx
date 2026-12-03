import { HandHeart, Lightbulb, PartyPopper, Sparkles, ThumbsUp } from "lucide-react";
import type { ReactionType } from "@/lib/constants";
import { cn } from "@/lib/utils";

export const REACTION_ICONS = { like: ThumbsUp, congrats: PartyPopper, support: HandHeart, helpful: Lightbulb, inspiring: Sparkles };
export const REACTION_COLORS: Record<ReactionType, string> = {
    like: "text-primary", congrats: "text-met", support: "text-unmet", helpful: "text-unknown", inspiring: "text-unknown",
};

const ReactionIcon = ({ type, className }: { type: ReactionType, className?: string }) => {
    const Icon = REACTION_ICONS[type];
    return <Icon className={cn("h-4 w-4", REACTION_COLORS[type], className)} aria-hidden="true" />;
}

export default ReactionIcon;
