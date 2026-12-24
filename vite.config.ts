import path from "node:path";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

/** While the dev server runs: serves the sample schemas as the command would, and reloads the page on a change. */
function serveSamples(): Plugin {
    return {
        name: "serve-samples",
        apply: (_config, { command, mode }) => command === "serve" && mode !== "test",
        async configureServer(server) {
            // Loaded through the server: Vite warns about a config that imports the project's source itself.
            const { loadSchemas, warningReporter } = await server.ssrLoadModule("/bin/schemaFiles.ts") as
                typeof import("./bin/schemaFiles");
            const { answerSchemaRequest } = await server.ssrLoadModule("/bin/schemaRequests.ts") as
                typeof import("./bin/schemaRequests");
            const { root, logger } = server.config;
            const samples = path.join(root, "samples");
            const report = warningReporter(line => logger.warn(line));
            const check = () => report(loadSchemas(samples).warnings);
            let timer: NodeJS.Timeout | undefined;

            server.middlewares.use((request, response, next) => {
                if (!answerSchemaRequest(request, response, samples)) {
                    next();
                }
            });
            server.watcher.add(samples);
            server.watcher.on("all", (_event, changed) => {
                const file = path.resolve(changed);
                if (!file.startsWith(`${samples}${path.sep}`) || !file.endsWith(".avsc")) {
                    return;
                }
                clearTimeout(timer);
                timer = setTimeout(() => {
                    check();
                    server.hot.send({ type: "full-reload" });
                }, 100);
            });
            check();
        },
    };
}

export default defineConfig({
    // Relative URLs, so that the built site works under any path.
    base: "./",
    plugins: [react(), serveSamples()],
    build: {
        // The prebuilt app that the command copies; it holds no schemas.
        outDir: "dist/app",
        // The app is a single bundle, mostly antd and React: about 1 MB, 320 kB compressed.
        chunkSizeWarningLimit: 1200,
    },
    test: {
        environment: "jsdom",
        include: ["src/**/*.test.{ts,tsx}", "bin/**/*.test.ts"],
        setupFiles: "./src/setupTests.ts",
        // Stylesheets are left empty in tests. This one is also read as text, by the test of the column caps.
        css: { include: /App\.css\?raw$/ },
    },
});
