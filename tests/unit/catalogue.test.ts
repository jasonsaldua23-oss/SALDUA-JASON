import { describe, expect, it } from "vitest";
import { normalizeCredential, seedCatalogue } from "@/lib/catalogue";
import { STARTER_CREDENTIALS, STARTER_RESOURCES, STARTER_SKILLS } from "@/lib/catalogue-data";
import { scalar } from "@/lib/db";

describe("normalizeCredential", () => {
    it("treats case, spacing and punctuation differences as the same credential", () => {
        expect(normalizeCredential("tesda nc ii shielded metal arc welding"))
            .toBe(normalizeCredential("TESDA NC II, Shielded Metal Arc Welding"));
        expect(normalizeCredential("  DOLE 40-hour   Basic OSH Training ")).toBe("dole 40 hour basic osh training");
    });

    it("keeps different credentials apart", () => {
        expect(normalizeCredential("NC II")).not.toBe(normalizeCredential("NC III"));
    });
});

describe("seedCatalogue", () => {
    it("loads the starter skills and credentials and is safe to run twice", async () => {
        await seedCatalogue();
        await seedCatalogue();

        const count = (table: string) => scalar<number>(`SELECT COUNT(*) FROM ${table}`);
        expect(await count("skills")).toBe(STARTER_SKILLS.length);
        expect(await count("credentials")).toBe(STARTER_CREDENTIALS.length);
    });

    it("has a resource target for every named skill or credential", () => {
        const names = new Set([...STARTER_SKILLS.map(([name]) => name), ...STARTER_CREDENTIALS]);
        for (const resource of STARTER_RESOURCES) {
            if (resource.kind !== "experience") expect(names.has(resource.target)).toBe(true);
        }
    });
});
