import type { INotification } from "@/models/notification.model";

const STATUS_WORDS: Record<string, string> = {
    received: "received", shortlisted: "shortlisted", interview: "invited to interview", not_selected: "not selected", hired: "hired",
};

// what a notification says and where it leads
export const describeNotification = (n: INotification): { text: string, href: string } => {
    const actor = n.actor ? `${n.actor.firstName} ${n.actor.lastName}` : "Someone";
    const mentorshipHref = n.entityId ? `/mentorship/${n.entityId}` : "/mentorship";
    const title = typeof n.data.title === "string" ? n.data.title : "a job";
    const eventTitle = typeof n.data.title === "string" ? `The event "${n.data.title}"` : "An event you are going to";
    switch (n.type) {
        case "reaction": return { text: `${actor} reacted to your post.`, href: `/posts/${n.entityId}` };
        case "comment": return { text: `${actor} commented on your post.`, href: `/posts/${n.entityId}` };
        case "repost": return { text: `${actor} reposted your post.`, href: `/posts/${n.entityId}` };
        case "connection_request": return { text: `${actor} wants to connect with you.`, href: "/network" };
        case "connection_accepted": return { text: `${actor} accepted your invitation. You are now connected.`, href: n.actor ? `/u/${n.actor.slug}` : "/network" };
        case "job_match": return { text: `A new job matches your profile: ${title}${typeof n.data.score === "number" ? ` (${n.data.score}% match)` : ""}.`, href: `/jobs/${n.entityId}` };
        case "job_invite": return { text: `${actor}${typeof n.data.org === "string" ? ` of ${n.data.org}` : ""} invites you to apply for ${title}.`, href: `/jobs/${n.entityId}` };
        case "application_received": return { text: `${actor} applied to ${title}.`, href: `/jobs/${n.entityId}/applicants` };
        case "application_status": {
            const status = STATUS_WORDS[String(n.data.status)] ?? String(n.data.status);
            return { text: `Your application to ${title} was updated: ${status}.`, href: "/applications" };
        }
        case "mentorship_request": return { text: `${actor} asked you to be their mentor.`, href: mentorshipHref };
        case "mentorship_accepted": return { text: `${actor} accepted your mentorship request.`, href: mentorshipHref };
        case "mentorship_declined": return { text: `${actor} cannot take your mentorship request right now.`, href: mentorshipHref };
        case "mentorship_ended": return { text: `${actor} ended your mentorship.`, href: mentorshipHref };
        case "session_proposed": return { text: `${actor} proposed a mentoring session.`, href: mentorshipHref };
        case "session_confirmed": return { text: `${actor} confirmed your mentoring session.`, href: mentorshipHref };
        case "session_cancelled": return { text: `${actor} cancelled a mentoring session.`, href: mentorshipHref };
        case "verified": return { text: "Career services verified your account. You now have full access to Skillbridge.", href: "/feed" };
        case "evidence_reviewed": {
            const name = typeof n.data.name === "string" ? n.data.name : "your certificate";
            return n.data.decision === "approved"
                ? { text: `Career services checked your proof of ${name}. It now shows as checked on your profile.`, href: "/u/me#certifications" }
                : { text: `Career services returned your proof of ${name}${typeof n.data.note === "string" && n.data.note ? `: "${n.data.note}"` : "."}`, href: "/u/me#certifications" };
        }
        case "event_changed": return { text: `${eventTitle} changed. Check the new date, time or place.`, href: `/events#event-${n.entityId}` };
        case "event_cancelled": return { text: `${eventTitle} was cancelled.`, href: "/events" };
        default: return { text: "You have a new update.", href: "/feed" };
    }
}
