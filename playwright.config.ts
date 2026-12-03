import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
const baseURL = `http://127.0.0.1:${PORT}`;

// Every run gets a fresh isolated PostgreSQL schema, shared by the app server, the setup and the tests
// (test workers inherit PG_SCHEMA, and global-teardown drops it when the run finishes).
process.env.PG_SCHEMA ??= `e2e_run_${Date.now().toString(36)}`;
process.env.PG_POOL_MAX ??= "2";
process.env.BCRYPT_ROUNDS = "8";
process.env.APP_URL = baseURL;
process.env.SMTP_HOST = "";
// the app server and the tests read the same encrypted personal details, so they share one test key
process.env.DATA_ENCRYPTION_KEY = "0f1e2d3c4b5a69788796a5b4c3d2e1f00f1e2d3c4b5a69788796a5b4c3d2e1f0";

// Uses the Chrome already installed on this machine, so no browser download is needed.
// Runs against a production build: pages are compiled up front, like real use, instead of on first visit.
export default defineConfig({
    testDir: "tests/e2e",
    globalSetup: "./tests/e2e/global-setup.ts",
    globalTeardown: "./tests/e2e/global-teardown.ts",
    timeout: 120_000,
    expect: { timeout: 15_000 },
    fullyParallel: false,
    // two browsers at a time: this PC runs out of memory with more
    workers: 2,
    reporter: [["list"]],
    use: { baseURL, trace: "retain-on-failure" },
    projects: [
        { name: "desktop", use: { ...devices["Desktop Chrome"], channel: "chrome" } },
        { name: "phone", use: { ...devices["Pixel 7"], channel: "chrome" } },
    ],
    webServer: {
        command: `npx next build && npx next start -p ${PORT}`,
        url: baseURL,
        reuseExistingServer: false,
        timeout: 400_000,
        env: {
            NEXT_DIST_DIR: ".next-e2e",
            NEXT_TELEMETRY_DISABLED: "1",
            PG_SCHEMA: process.env.PG_SCHEMA,
            PG_POOL_MAX: "5",
            BCRYPT_ROUNDS: process.env.BCRYPT_ROUNDS,
            APP_URL: process.env.APP_URL,
            SMTP_HOST: process.env.SMTP_HOST,
            DATA_ENCRYPTION_KEY: process.env.DATA_ENCRYPTION_KEY,
        },
    },
});
