// Link previews: the title, site and description of a page shared in a post, fetched by the server.
// Fetching an address a member typed is a server-side request forgery risk, so:
//  - only http and https on their standard ports, and no user:password@ in the address;
//  - every address a name resolves to must be public (private, loopback, link-local, carrier-grade NAT, multicast,
//    documentation and reserved ranges are refused). The check runs inside the connection's own DNS lookup, so a
//    name cannot resolve to a public address for the check and a private one for the connection (DNS rebinding);
//  - at most 3 redirects, each checked the same way; 5 seconds in all; the first 512 KB; HTML only;
//  - no cookies or credentials are sent, and only plain text from the page is kept and shown (no images or scripts).
import dns from "dns";
import http from "http";
import https from "https";
import net from "net";
import { one, run } from "@/lib/db";
import { publish } from "@/lib/realtime";
import { nowIso } from "@/lib/time";

const BLOCKED = new net.BlockList();
for (const [address, prefix] of [
    ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24],
    ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24],
    ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) BLOCKED.addSubnet(address, prefix, "ipv4");
// (IPv4-mapped addresses, ::ffff:0:0/96, are refused in isPublicAddress: as a BlockList rule they would also match
// every plain IPv4 address)
for (const [address, prefix] of [
    ["::", 96], ["::1", 128], ["64:ff9b::", 96], ["64:ff9b:1::", 48], ["100::", 64], ["2001::", 23], ["2001:db8::", 32],
    ["2002::", 16], ["fc00::", 7], ["fe80::", 10], ["fec0::", 10], ["ff00::", 8],
] as const) BLOCKED.addSubnet(address, prefix, "ipv6");

// an address on the public internet (anything unparseable counts as not public)
export const isPublicAddress = (address: string) => {
    const family = net.isIP(address);
    if (family === 4) return !BLOCKED.check(address, "ipv4");
    if (family === 6) return !/^::ffff:/i.test(address) && !BLOCKED.check(address, "ipv6");
    return false;
}

// the address to fetch, or null when it must not be fetched
export const checkPreviewUrl = (raw: string) => {
    let url: URL;
    try { url = new URL(raw.trim()); } catch { return null; }
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (url.username || url.password || url.port) return null;   // URL drops :80 and :443, so any port left is non-standard
    const host = url.hostname.replace(/^\[|\]$/g, "").replace(/\.+$/, "").toLowerCase();
    if (!host || host === "localhost" || /\.(localhost|local|internal|lan|home|corp)$/.test(host) || !host.includes(".") && !net.isIP(host)) return null;
    if (net.isIP(host) && !isPublicAddress(host)) return null;
    url.hash = "";
    return url;
}

type Resolver = (hostname: string, options: dns.LookupAllOptions, callback: (error: NodeJS.ErrnoException | null, addresses: dns.LookupAddress[]) => void) => void;

// A DNS lookup for http(s).request that refuses names with any address that is not allowed (public by default).
export const guardedLookup = (allowed: (address: string) => boolean = isPublicAddress, resolve: Resolver = dns.lookup as unknown as Resolver): net.LookupFunction =>
    (hostname, options, callback) => {
        resolve(hostname, { all: true }, (error, addresses) => {
            if (error) return callback(error, "", 0);
            if (addresses.length === 0 || addresses.some((a) => !allowed(a.address))) {
                return callback(Object.assign(new Error(`Refused to connect to ${hostname}: not a public address`), { code: "EBLOCKED" }), "", 0);
            }
            if ((options as dns.LookupOptions).all) return (callback as unknown as (e: null, a: dns.LookupAddress[]) => void)(null, addresses);
            callback(null, addresses[0].address, addresses[0].family);
        });
    };

const MAX_BYTES = 512 * 1024;
const TIMEOUT_MS = 5000;
const MAX_REDIRECTS = 3;

export type FetchOptions = {
    allowed?: (address: string) => boolean,   // tests only: let a local test server through
    anyPort?: boolean,                        // tests only: the local test server's port
};

type Page = { html: string, url: URL };

const charsetOf = (contentType: string, head: Buffer) =>
    contentType.match(/charset=["']?([\w-]+)/i)?.[1] ?? head.subarray(0, 2048).toString("latin1").match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1] ?? "utf-8";

const decode = (bytes: Buffer, charset: string) => {
    try { return new TextDecoder(charset.toLowerCase(), { fatal: false }).decode(bytes); } catch { return new TextDecoder("utf-8").decode(bytes); }
}

const getOnce = (url: URL, deadline: number, options: FetchOptions) => new Promise<{ page?: Page, redirect?: URL }>((resolve) => {
    const allowed = options.allowed ?? isPublicAddress;
    const host = url.hostname.replace(/^\[|\]$/g, "");
    // an address written as numbers needs no lookup, so it is checked here
    if (net.isIP(host) && !allowed(host)) return resolve({});
    const remaining = deadline - Date.now();
    if (remaining <= 0) return resolve({});

    const client = url.protocol === "https:" ? https : http;
    const request = client.request(url, {
        method: "GET", agent: false, timeout: remaining, lookup: guardedLookup(allowed),
        headers: { "User-Agent": "SkillbridgeLinkPreview/1.0", Accept: "text/html,application/xhtml+xml;q=0.9", "Accept-Language": "en" },
    }, (response) => {
        const status = response.statusCode ?? 0;
        if (status >= 300 && status < 400 && response.headers.location) {
            response.resume();
            try { return resolve({ redirect: new URL(response.headers.location, url) }); } catch { return resolve({}); }
        }
        const contentType = String(response.headers["content-type"] ?? "");
        if (status !== 200 || !/text\/html|application\/xhtml\+xml/i.test(contentType)) { response.resume(); return resolve({}); }
        const chunks: Buffer[] = [];
        let size = 0;
        response.on("data", (chunk: Buffer) => {
            chunks.push(chunk);
            size += chunk.length;
            if (size >= MAX_BYTES) response.destroy();   // enough for the <head>
        });
        const done = () => {
            const bytes = Buffer.concat(chunks).subarray(0, MAX_BYTES);
            resolve({ page: { html: decode(bytes, charsetOf(contentType, bytes)), url } });
        };
        response.on("end", done);
        response.on("close", done);
        response.on("error", () => resolve({}));
    });
    // Fix: socket inactivity timeouts alone allow a trickling response to run indefinitely.
    const deadlineTimer = setTimeout(() => {
        resolve({});
        request.destroy();
    }, remaining);
    request.once("close", () => clearTimeout(deadlineTimer));
    request.on("timeout", () => request.destroy());
    request.on("error", () => resolve({}));
    request.end();
});

// the page behind an address, following up to three redirects that pass the same checks
export const fetchPage = async (start: URL, options: FetchOptions = {}): Promise<Page | null> => {
    const deadline = Date.now() + TIMEOUT_MS;
    let url = start;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
        const result = await getOnce(url, deadline, options);
        if (result.page) return result.page;
        if (!result.redirect) return null;
        const next = options.anyPort ? result.redirect : checkPreviewUrl(result.redirect.href);
        if (!next || (next.protocol !== "http:" && next.protocol !== "https:")) return null;
        url = next;
    }
    return null;
}

// ---------- reading a page's title and description ----------

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”" };

export const decodeEntities = (text: string) => text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
    if (code[0] === "#") {
        const n = code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
        return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : match;
    }
    return ENTITIES[code.toLowerCase()] ?? match;
});

const clean = (text: string | undefined, max: number) => {
    const value = decodeEntities(text ?? "").replace(/\s+/g, " ").trim();
    return value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value;
}

export type PreviewText = { title: string, description: string, siteName: string };

export const parseMeta = (html: string, pageUrl: URL): PreviewText | null => {
    const headEnd = html.search(/<\/head>/i);
    const head = headEnd === -1 ? html : html.slice(0, headEnd);
    const meta = new Map<string, string>();
    for (const tag of head.match(/<meta\b[^>]*>/gi) ?? []) {
        const attributes = new Map<string, string>();
        for (const [, name, , double, single, bare] of Array.from(tag.matchAll(/([a-zA-Z:_-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+))/g))) {
            attributes.set(name.toLowerCase(), double ?? single ?? bare ?? "");
        }
        const key = (attributes.get("property") ?? attributes.get("name"))?.toLowerCase();
        const content = attributes.get("content");
        if (key && content !== undefined && !meta.has(key)) meta.set(key, content);
    }
    const title = clean(meta.get("og:title") ?? meta.get("twitter:title") ?? head.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1], 200);
    const description = clean(meta.get("og:description") ?? meta.get("twitter:description") ?? meta.get("description"), 300);
    if (!title && !description) return null;
    return { title, description, siteName: clean(meta.get("og:site_name"), 100) || pageUrl.hostname.replace(/^www\./, "") };
}

// ---------- stored previews ----------

export type LinkPreview = PreviewText & { url: string, status: "ok" | "failed", fetchedAt: string };

const FRESH_DAYS = 7;
const RETRY_FAILED_DAYS = 1;

export const getLinkPreview = (url: string) =>
    one<LinkPreview>('SELECT url, status, title, description, site_name AS "siteName", fetched_at AS "fetchedAt" FROM link_previews WHERE url = $1', [url]);

const savePreview = async (url: string, text: PreviewText | null) => {
    await run(`
        INSERT INTO link_previews (url, status, title, description, site_name, fetched_at) VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT(url) DO UPDATE SET status = excluded.status, title = excluded.title, description = excluded.description,
            site_name = excluded.site_name, fetched_at = excluded.fetched_at
    `, [url, text ? "ok" : "failed", text?.title ?? "", text?.description ?? "", text?.siteName ?? "", nowIso()]);
}

const isStale = (preview: LinkPreview) =>
    Date.now() - new Date(preview.fetchedAt).getTime() > (preview.status === "ok" ? FRESH_DAYS : RETRY_FAILED_DAYS) * 86_400_000;

// the first web address in a post's text
export const firstUrl = (text: string) => text.match(/https?:\/\/[^\s<>"']+/)?.[0]?.replace(/[.,;:!?)\]]+$/, "");

const inFlight = new Set<string>();

// Fetches (or refreshes) a preview unless a recent one is stored. Runs after the post is saved, so posting never
// waits for another website; the author's open pages refresh once it is ready.
export const refreshLinkPreview = async (raw: string, options: FetchOptions & { notify?: number } = {}) => {
    const cached = await getLinkPreview(raw);
    if ((cached && !isStale(cached)) || inFlight.has(raw)) return cached;
    inFlight.add(raw);
    try {
        const url = options.anyPort ? new URL(raw) : checkPreviewUrl(raw);
        const page = url ? await fetchPage(url, options) : null;
        await savePreview(raw, page ? parseMeta(page.html, page.url) : null);
        const saved = await getLinkPreview(raw);
        if (saved?.status === "ok" && options.notify) publish(options.notify, { kind: "refresh" });
        return saved;
    } finally {
        inFlight.delete(raw);
    }
}
