import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
    test: {
        environment: "node",
        include: ["tests/unit/**/*.test.ts"],
        setupFiles: ["tests/unit/setup.ts"],
        fileParallelism: false,
        testTimeout: 30_000,
        hookTimeout: 45_000,
        // every test file gets its own isolated PostgreSQL schema (tests/unit/setup.ts); cheap password hashing keeps tests fast
        env: {
            PG_POOL_MAX: "3", BCRYPT_ROUNDS: "4", APP_URL: "http://localhost:3000", SMTP_HOST: "",
            // a fixed test key for the encrypted personal details (lib/encryption.ts)
            DATA_ENCRYPTION_KEY: "0f1e2d3c4b5a69788796a5b4c3d2e1f00f1e2d3c4b5a69788796a5b4c3d2e1f0",
        },
    },
    resolve: {
        alias: { "@": fileURLToPath(new URL(".", import.meta.url)) },
    },
});
