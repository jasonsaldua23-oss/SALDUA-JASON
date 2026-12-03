// Demo connections, posts, reactions and comments (phases 3 and 4). Runs only while there are no posts yet.
import { run, scalar } from "@/lib/db";
import type { ReactionType } from "@/lib/constants";
import { notifyUser } from "@/lib/notify";
import { sendRequest } from "@/models/connection.model";
import { createConversation } from "@/models/message.model";
import { addComment, createPost, setReaction } from "@/models/post.model";
import { findUserRowByEmail } from "@/models/user.model";

const id = async (name: string) => {
    const row = await findUserRowByEmail(`${name}@demo.skillbridge.test`);
    if (!row) throw new Error(`Demo account ${name} is missing; run the account seed first.`);
    return row.id;
}

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();

const CONNECTIONS = [
    ["pia.aquino", "jerome.castillo"], ["pia.aquino", "juan.delacruz"], ["pia.aquino", "nestor.pascual"], ["juan.delacruz", "mark.santos"],
    ["juan.delacruz", "joy.ramos"], ["mark.santos", "joy.ramos"], ["grace.villareal", "mark.santos"], ["rico.garcia", "nestor.pascual"],
    ["kevin.bautista", "andrea.lim"], ["paul.navarro", "bea.torres"], ["jerome.castillo", "mae.domingo"],
];

type DemoPost = {
    author: string, hours: number, body: string, linkUrl?: string, repostOf?: number,
    reactions?: [string, ReactionType][], comments?: [string, string][],
};

const POSTS: DemoPost[] = [
    {
        author: "careers", hours: 70,
        body: "Welcome to Skillbridge! 🎓\n\nThis is a home for graduates of every program: nurses, teachers, accountants, engineers, technicians and more. Complete your profile (skills with levels, licences and certificates, work history) so job matches can explain how you line up with each opening. Questions? Message career services any time.",
        reactions: [["pia.aquino", "like"], ["juan.delacruz", "like"], ["nestor.pascual", "support"], ["mark.santos", "like"]],
    },
    {
        author: "ramon.reyes", hours: 26,
        body: "We're hiring two CNC machine operators for our Malolos plant. Day shift, with training on our Haas machines. Machine Technology graduates are welcome to apply; the job will be on Skillbridge Jobs this week.",
        reactions: [["jerome.castillo", "like"], ["mae.domingo", "inspiring"]],
        comments: [["mae.domingo", "Is a TESDA NC II required for this?"], ["ramon.reyes", "Preferred, not required. We value machine shop OJT experience."]],
    },
    {
        author: "pia.aquino", hours: 50,
        body: "Finished my first preventive maintenance training at work today. Next goal: basic PLC troubleshooting. Any course recommendations from fellow grads?",
        reactions: [["jerome.castillo", "congrats"], ["juan.delacruz", "like"], ["nestor.pascual", "inspiring"]],
        comments: [["nestor.pascual", "Great start, Pia! Start with ladder logic basics, then practise on a trainer kit. Happy to share my notes."], ["pia.aquino", "Thank you, Sir Nestor! I'll message you."]],
    },
    {
        author: "juan.delacruz", hours: 5,
        body: "Planning to take the CCNA next year. For those who passed: did you self-study or take a review class?",
        reactions: [["mark.santos", "helpful"]],
        comments: [["mark.santos", "Self-study plus a lot of Packet Tracer labs worked for me."], ["grace.villareal", "Lab practice matters most. Budget 3 to 4 months."]],
    },
    {
        author: "paul.navarro", hours: 96,
        body: "Sharing the AutoCAD keyboard shortcut sheet I give every new drafter on our team. It saves hours each week.",
        linkUrl: "https://example.org/autocad-shortcuts",
        reactions: [["bea.torres", "helpful"], ["andrea.lim", "like"]],
    },
    {
        author: "nestor.pascual", hours: 140,
        body: "Our plant in Meycauayan is accepting 2 OJT trainees for the maintenance team this summer. Electrical and Machine Technology students preferred. Message me for details.",
        reactions: [["rico.garcia", "support"], ["pia.aquino", "like"]],
    },
    {
        author: "kevin.bautista", hours: 30,
        body: "One year as an electronics technician today. Grateful to our faculty for all the soldering practice!",
        reactions: [["andrea.lim", "congrats"], ["pia.aquino", "congrats"]],
    },
];

// demo conversations (phase 5); runs only while there are no messages yet
export const seedMessages = async () => {
    if (((await scalar<number>("SELECT COUNT(*) FROM messages")) ?? 0) > 0) return 0;
    const careers = (await findUserRowByEmail("careers@demo.skillbridge.test"))!.id;
    const pia = await id("pia.aquino"), nestor = await id("nestor.pascual");

    const thread = async (a: number, b: number, lines: [number, string, number][], readUpTo: Record<number, number>) => {
        const conversationId = await createConversation(a, b);
        for (const [sender, body, hours] of lines) {
            await run("INSERT INTO messages (conversation_id, sender_id, body, created_at) VALUES ($1, $2, $3, $4)", [conversationId, sender, body, hoursAgo(hours)]);
        }
        await run("UPDATE conversations SET last_message_at = $1 WHERE id = $2", [hoursAgo(lines[lines.length - 1][2]), conversationId]);
        for (const [user, hours] of Object.entries(readUpTo)) {
            await run("UPDATE conversation_members SET last_read_at = $1 WHERE conversation_id = $2 AND user_id = $3", [hoursAgo(hours), conversationId, Number(user)]);
        }
    }

    await thread(pia, nestor, [
        [pia, "Good morning, Sir Nestor! Thank you for the PLC tip on my post.", 49],
        [nestor, "Good morning, Pia. Start with ladder logic: contacts, coils, timers. I'll send you my notes.", 48],
        [pia, "Thank you po! Is a trainer kit expensive?", 47],
        [nestor, "Our plant has one. You can practise on a Saturday if you like.", 46],
    ], { [pia]: 45, [nestor]: 45 });
    await thread(careers, pia, [
        [careers, "Hi Pia! Your profile is one of the most complete on Skillbridge. Would you share your OJT experience at our alumni talk next month?", 3],
    ], { [careers]: 3 });
    return 2;
}

export const seedSocial = async () => {
    if (((await scalar<number>("SELECT COUNT(*) FROM posts")) ?? 0) > 0) return { connections: 0, posts: 0 };

    let connections = 0;
    for (const [a, b] of CONNECTIONS) {
        const aId = await id(a), bId = await id(b);
        await sendRequest(aId, bId);
        await sendRequest(bId, aId);   // the reverse request accepts it
        connections++;
    }
    // one invitation waiting for Pia, and one she sent
    const piaId = await id("pia.aquino");
    const maeId = await id("mae.domingo");
    const ricoId = await id("rico.garcia");
    await sendRequest(maeId, piaId);
    await notifyUser(piaId, { type: "connection_request", actorId: maeId, entityType: "user", entityId: maeId });
    await sendRequest(piaId, ricoId);

    const postIds: number[] = [];
    for (const post of POSTS) {
        const author = post.author === "careers" ? (await findUserRowByEmail("careers@demo.skillbridge.test"))!.id : await id(post.author);
        const postId = await createPost(author, { body: post.body, imageFileId: null, linkUrl: post.linkUrl ?? "", repostOf: null });
        await run("UPDATE posts SET created_at = $1, updated_at = $2 WHERE id = $3", [hoursAgo(post.hours), hoursAgo(post.hours), postId]);
        postIds.push(postId);
        for (const [who, type] of post.reactions ?? []) await setReaction(postId, await id(who), type);
        for (const [i, [who, body]] of Array.from((post.comments ?? []).entries())) {
            const commentId = await addComment(postId, await id(who), body);
            await run("UPDATE comments SET created_at = $1 WHERE id = $2", [hoursAgo(post.hours - 1 - i), commentId]);
        }
    }
    // a repost with thoughts
    const repostId = await createPost(ricoId, { body: "Great chance for students who want hands-on maintenance work. Sir Nestor is a very good mentor.", imageFileId: null, linkUrl: "", repostOf: postIds[5] });
    await run("UPDATE posts SET created_at = $1, updated_at = $2 WHERE id = $3", [hoursAgo(120), hoursAgo(120), repostId]);

    // a few notifications for the showcase account
    const nestorId = await id("nestor.pascual");
    await notifyUser(piaId, { type: "reaction", actorId: nestorId, entityType: "post", entityId: postIds[2] });
    await notifyUser(piaId, { type: "comment", actorId: nestorId, entityType: "post", entityId: postIds[2] });
    return { connections, posts: postIds.length + 1 };
}
