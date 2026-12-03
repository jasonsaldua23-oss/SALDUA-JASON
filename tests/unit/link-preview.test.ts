import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
    checkPreviewUrl, decodeEntities, fetchPage, firstUrl, getLinkPreview, guardedLookup, isPublicAddress, parseMeta, refreshLinkPreview,
} from "@/lib/link-preview";

describe("which addresses may be fetched", () => {
    it("allows only public internet addresses", () => {
        for (const address of ["8.8.8.8", "1.1.1.1", "2606:4700:4700::1111"]) expect(isPublicAddress(address)).toBe(true);
        for (const address of [
            "127.0.0.1", "10.1.2.3", "172.16.5.4", "192.168.1.10", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "255.255.255.255",
            "::1", "::", "fe80::1", "fd12:3456::1", "::ffff:127.0.0.1", "2001:db8::1", "not an address",
        ]) expect(isPublicAddress(address)).toBe(false);
    });

    it("refuses odd schemes, credentials, ports and local names", () => {
        expect(checkPreviewUrl("https://www.example.com/jobs?id=1#apply")?.href).toBe("https://www.example.com/jobs?id=1");
        expect(checkPreviewUrl("http://example.com:80/")?.href).toBe("http://example.com/");
        for (const bad of [
            "ftp://example.com/", "file:///etc/passwd", "https://user:pass@example.com/", "http://example.com:8080/", "http://localhost/", "http://intranet/",
            "http://printer.local/", "http://127.0.0.1/", "http://[::1]/", "http://169.254.169.254/latest/meta-data", "javascript:alert(1)", "not a url",
        ]) expect(checkPreviewUrl(bad)).toBeNull();
    });

    it("refuses a name that resolves to a private address, at connection time", async () => {
        const lookup = guardedLookup(undefined, (_host, _options, callback) => callback(null, [{ address: "93.184.216.34", family: 4 }, { address: "10.0.0.5", family: 4 }]));
        const result = await new Promise<{ error: Error | null, address: unknown }>((resolve) =>
            lookup("rebind.example", {}, (error, address) => resolve({ error, address })));
        expect(result.error?.message).toMatch(/not a public address/);

        const ok = guardedLookup(undefined, (_host, _options, callback) => callback(null, [{ address: "93.184.216.34", family: 4 }]));
        const single = await new Promise<{ error: Error | null, address: unknown }>((resolve) => ok("example.com", {}, (error, address) => resolve({ error, address })));
        expect(single).toEqual({ error: null, address: "93.184.216.34" });
    });
});

describe("reading a page", () => {
    const url = new URL("https://www.jobs.example/post/1");

    it("prefers Open Graph tags, decodes entities and trims long text", () => {
        const html = `<html><head><title>Fallback</title>
            <meta property="og:title" content="Staff Nurse &amp; Ward Aide &#8211; Apply">
            <meta name='description' content="Plain description">
            <meta property="og:description" content="${"Long ".repeat(100)}">
            <meta property="og:site_name" content="Riverside Careers"></head><body><meta property="og:title" content="ignored"></body></html>`;
        const meta = parseMeta(html, url)!;
        expect(meta.title).toBe("Staff Nurse & Ward Aide – Apply");
        expect(meta.siteName).toBe("Riverside Careers");
        expect(meta.description.length).toBeLessThanOrEqual(300);
        expect(meta.description.endsWith("…")).toBe(true);
    });

    it("falls back to the title tag and the host name, and gives up on pages with nothing to show", () => {
        expect(parseMeta("<title>\n  Hiring  now\n</title>", url)).toEqual({ title: "Hiring now", description: "", siteName: "jobs.example" });
        expect(parseMeta("<html><body>No head</body></html>", url)).toBeNull();
        expect(decodeEntities("&lt;b&gt; &#x41; &quot;&apos; &unknown;")).toBe("<b> A \"' &unknown;");
    });

    it("finds the first web address in a post", () => {
        expect(firstUrl("Apply here: https://jobs.example/nurse, closes Friday.")).toBe("https://jobs.example/nurse");
        expect(firstUrl("No link")).toBeUndefined();
    });
});

describe("fetching (against a local test server)", () => {
    let server: http.Server;
    let base = "";
    let hits = 0;

    beforeAll(async () => {
        server = http.createServer((request, response) => {
            hits++;
            if (request.url === "/redirect") { response.writeHead(302, { Location: "/page" }); return response.end(); }
            if (request.url === "/image") { response.writeHead(200, { "Content-Type": "image/png" }); return response.end("png"); }
            if (request.url === "/loop") { response.writeHead(302, { Location: "/loop" }); return response.end(); }
            // Regression: bytes arrive often enough to defeat a socket inactivity timeout.
            if (request.url === "/trickle") {
                response.writeHead(200, { "Content-Type": "text/html" });
                response.write("<head>");
                const timer = setInterval(() => response.write(" "), 100);
                response.on("close", () => clearInterval(timer));
                return;
            }
            response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
            response.end(`<head><meta property="og:title" content="Graduate Job Fair"><meta name="description" content="Meet 40 employers."></head>`);
        });
        await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
        base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    });
    afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

    const local = { allowed: () => true, anyPort: true };

    it("enforces the total deadline even when the response keeps sending bytes", async () => {
        const start = Date.now();
        expect(await fetchPage(new URL(`${base}/trickle`), local)).toBeNull();
        expect(Date.now() - start).toBeLessThan(7000);
    });

    it("is refused for a private address unless explicitly allowed", async () => {
        expect(await fetchPage(new URL(`${base}/page`))).toBeNull();
        expect((await fetchPage(new URL(`${base}/page`), local))?.html).toContain("Graduate Job Fair");
    });

    it("follows a few redirects, but not forever, and only reads HTML", async () => {
        expect((await fetchPage(new URL(`${base}/redirect`), local))?.url.pathname).toBe("/page");
        expect(await fetchPage(new URL(`${base}/loop`), local)).toBeNull();
        expect(await fetchPage(new URL(`${base}/image`), local)).toBeNull();
    });

    it("stores the preview and does not fetch it again while it is fresh", async () => {
        const link = `${base}/page?post=1`;
        const preview = await refreshLinkPreview(link, local);
        expect(preview).toMatchObject({ status: "ok", title: "Graduate Job Fair", description: "Meet 40 employers.", siteName: "127.0.0.1" });
        const before = hits;
        await refreshLinkPreview(link, local);
        expect(hits).toBe(before);
        expect((await getLinkPreview(link))?.status).toBe("ok");

        // an address that must not be fetched is remembered as failed, without any request
        expect(await refreshLinkPreview("http://192.168.0.1/admin")).toMatchObject({ status: "failed" });
    });
});
