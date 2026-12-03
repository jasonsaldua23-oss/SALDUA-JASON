import { describe, expect, it } from "vitest";
import { run } from "@/lib/db";
import { saveExperience } from "@/models/experience.model";
import {
    connectionState, countMutualConnections, listConnectionIds, removeConnection, respondToRequest, sendRequest, suggestPeople, withdrawRequest,
} from "@/models/connection.model";
import { searchAlumni } from "@/models/directory.model";
import { updateIntro } from "@/models/profile.model";
import { makeAlumni } from "./helpers";

const connect = async (a: number, b: number) => { await sendRequest(a, b); await sendRequest(b, a); };

describe("connection requests", () => {
    it("goes from request to connection, seen from both sides", async () => {
        const a = await makeAlumni(), b = await makeAlumni();
        expect(await sendRequest(a, b)).toBe("sent");
        expect((await connectionState(a, b)).state).toBe("sent");
        expect((await connectionState(b, a)).state).toBe("received");
        expect(await sendRequest(a, b)).toBe("exists");

        const request = await connectionState(b, a);
        if (request.state !== "received") throw new Error("expected a received request");
        expect(await respondToRequest(a, request.id, true)).toBeUndefined();   // only the person asked may answer
        expect(await respondToRequest(b, request.id, true)).toBe(a);
        expect((await connectionState(a, b)).state).toBe("connected");
        expect(await listConnectionIds(a)).toEqual([b]);
    });

    it("connects straight away when you ask someone who already asked you", async () => {
        const a = await makeAlumni(), b = await makeAlumni();
        await sendRequest(a, b);
        expect(await sendRequest(b, a)).toBe("accepted");
        expect((await connectionState(a, b)).state).toBe("connected");
    });

    it("lets the sender withdraw and the receiver ignore, after which a new request is possible", async () => {
        const a = await makeAlumni(), b = await makeAlumni();
        await sendRequest(a, b);
        const sent = await connectionState(a, b);
        if (sent.state !== "sent") throw new Error("expected a sent request");
        expect(await withdrawRequest(b, sent.id)).toBe(false);
        expect(await withdrawRequest(a, sent.id)).toBe(true);

        await sendRequest(a, b);
        const again = await connectionState(b, a);
        if (again.state !== "received") throw new Error("expected a received request");
        await respondToRequest(b, again.id, false);
        expect((await connectionState(a, b)).state).toBe("none");
    });

    it("allows only one link per pair and removes connections", async () => {
        const a = await makeAlumni(), b = await makeAlumni();
        await connect(a, b);
        await expect(run("INSERT INTO connections (requester_id, addressee_id) VALUES ($1, $2)", [b, a])).rejects.toMatchObject({ code: "23505" });
        expect(await removeConnection(b, a)).toBe(true);
        expect(await listConnectionIds(a)).toEqual([]);
    });

    it("counts mutual connections", async () => {
        const a = await makeAlumni(), b = await makeAlumni(), shared = await makeAlumni();
        await connect(a, shared);
        await connect(b, shared);
        expect(await countMutualConnections(a, b)).toBe(1);
    });
});

describe("people you may know", () => {
    it("suggests unlinked verified alumni, ranked by what you share", async () => {
        const me = await makeAlumni({ program: "Drafting Technology", gradYear: 2021 });
        const sameBatch = await makeAlumni({ program: "Drafting Technology", gradYear: 2021 });
        const other = await makeAlumni({ program: "Computer Technology", gradYear: 2015 });
        const connected = await makeAlumni({ program: "Drafting Technology", gradYear: 2021 });
        const pending = await makeAlumni({ status: "pending", program: "Drafting Technology", gradYear: 2021 });
        await connect(me, connected);

        const suggestions = await suggestPeople(me, 50);
        const ids = suggestions.map((person) => person.id);
        expect(ids).toContain(sameBatch);
        expect(ids).not.toContain(connected);
        expect(ids).not.toContain(pending);
        expect(ids).not.toContain(me);
        expect(ids.indexOf(sameBatch)).toBeLessThan(ids.indexOf(other));
        expect(suggestions.find((person) => person.id === sameBatch)?.reasons).toEqual(expect.arrayContaining(["Also Drafting Technology", "Same batch (2021)"]));
    });
});

describe("alumni directory", () => {
    it("filters by name, batch, program, company and location", async () => {
        const zed = await makeAlumni({ firstName: "Zedrick", lastName: "Quintos", program: "Electronics Technology", gradYear: 2017 });
        await updateIntro(zed, { firstName: "Zedrick", lastName: "Quintos", headline: "Test Engineer", location: "Angeles, Pampanga" });
        await saveExperience(zed, { title: "Test Engineer", company: "Zylo Semiconductors", careerArea: "Electrical & Electronics", employmentType: "Full-time", location: "", startMonth: "2020-01", endMonth: null, description: "" });

        const only = async (filters: Parameters<typeof searchAlumni>[0]) => (await searchAlumni(filters)).people.map((person) => person.id);
        expect(await only({ q: "zedrick" })).toEqual([zed]);
        expect(await only({ q: "Zedrick", gradYear: 2017, program: "Electronics Technology" })).toEqual([zed]);
        expect(await only({ q: "Zedrick", gradYear: 2018 })).toEqual([]);
        expect(await only({ company: "zylo" })).toEqual([zed]);
        expect(await only({ area: "Electrical & Electronics", q: "Quintos" })).toEqual([zed]);
        expect(await only({ location: "Pampanga", q: "Zedrick" })).toEqual([zed]);
        expect((await searchAlumni({ q: "Zedrick" })).people[0].currentJob).toBe("Test Engineer at Zylo Semiconductors");
    });

    it("treats % in a search as a literal character", async () => {
        await makeAlumni({ firstName: "Percy", lastName: "Literal" });
        expect((await searchAlumni({ q: "%" })).total).toBe(0);
    });
});
