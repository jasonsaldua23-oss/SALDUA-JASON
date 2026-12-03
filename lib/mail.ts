import { createTransport, type Transporter } from "nodemailer";
import { all, run, scalar } from "@/lib/db";
import { nowIso } from "@/lib/time";

export const smtpConfigured = () => !!process.env.SMTP_HOST;

export const appUrl = () => (process.env.APP_URL || "http://localhost:3000").replace(/\/+$/, "");

let transport: Transporter | undefined;
const getTransport = () => {
    transport ??= createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT) || 587,
        secure: Number(process.env.SMTP_PORT) === 465,
        auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
    return transport;
}

export const sendMail = async ({ to, subject, text, sensitive = false }: { to: string, subject: string, text: string, sensitive?: boolean }) => {
    // When real SMTP is configured, never persist raw auth codes or secret one-time links in email_outbox.
    const storedText = sensitive && smtpConfigured() ? "[Redacted: sensitive sign-in code or account link sent by email]" : text;
    const id = (await scalar<number>(
        "INSERT INTO email_outbox (to_email, subject, body_text) VALUES ($1, $2, $3) RETURNING id",
        [to, subject, storedText],
    ))!;
    if (!smtpConfigured()) return;

    try {
        await getTransport().sendMail({ from: process.env.MAIL_FROM || "Skillbridge <no-reply@skillbridge.local>", to, subject, text });
        await run("UPDATE email_outbox SET sent_at = $1 WHERE id = $2", [nowIso(), id]);
    } catch (error) {
        await run("UPDATE email_outbox SET error = $1 WHERE id = $2", [String(error).slice(0, 500), id]);
        console.error("Email delivery failed:", error);
    }
}

export interface IOutboxEmail {
    id: number,
    toEmail: string,
    subject: string,
    bodyText: string,
    sentAt: string | null,
    error: string | null,
    createdAt: string,
}

export const listOutbox = async (toEmail?: string, limit = 50): Promise<IOutboxEmail[]> => {
    const rows = await all<{
        id: number, to_email: string, subject: string, body_text: string, sent_at: string | null, error: string | null, created_at: string,
    }>(
        toEmail
            ? "SELECT id, to_email, subject, body_text, sent_at, error, created_at FROM email_outbox WHERE to_email = $1 ORDER BY id DESC LIMIT $2"
            : "SELECT id, to_email, subject, body_text, sent_at, error, created_at FROM email_outbox ORDER BY id DESC LIMIT $1",
        toEmail ? [toEmail, limit] : [limit],
    );
    return rows.map((row): IOutboxEmail => ({
        id: row.id, toEmail: row.to_email, subject: row.subject, bodyText: row.body_text,
        sentAt: row.sent_at, error: row.error, createdAt: row.created_at,
    }));
}
