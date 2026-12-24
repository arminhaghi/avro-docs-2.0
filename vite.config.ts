import { execFileSync } from "node:child_process";
import path from "node:path";
import react from "@vitejs/plugin-react";
import { normalizePath, type Plugin } from "vite";
import { defineConfig } from "vitest/config";

/** While the dev server runs: rebuilds the schema list when a schema changes, and reloads the page. */
function watchSchemas(): Plugin {
    return {
        name: "watch-schemas",
        apply: "serve",
        configureServer(server) {
            const { root, logger } = server.config;
            const schemas = normalizePath(path.join(root, "public/avro"));
            const list = normalizePath(path.join(root, "src/schema-index.json"));
            server.watcher.add(schemas);
            server.watcher.on("all", (_event, changed) => {
                const file = normalizePath(path.resolve(changed));
                if (!file.startsWith(`${schemas}/`) || !file.endsWith(".avsc")) {
                    return;
                }
                try {
                    execFileSync(process.execPath, ["--import", "tsx", "bin/GenerateList.ts"], { cwd: root, stdio: "inherit" });
                } catch {
                    logger.error("Could not update the schema list; see the error above.");
                    return;
                }
                // Drop the cached list now, so that the reloaded page cannot get the old one.
                server.environments.client.moduleGraph.onFileChange(list);
                server.hot.send({ type: "full-reload" });
            });
        },
    };
}

export default defineConfig({
    // Relative URLs, so that the built site works under any path.
    base: "./",
    plugins: [react(), watchSchemas()],
    build: {
        outDir: "build",
        // The app is a single bundle, mostly antd and React: about 1 MB, 320 kB compressed.
        chunkSizeWarningLimit: 1200,
    },
    test: {
        environment: "jsdom",
        include: ["src/**/*.test.{ts,tsx}", "bin/**/*.test.ts"],
        setupFiles: "./src/setupTests.ts",
    },
});
