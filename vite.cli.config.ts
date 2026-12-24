import { defineConfig } from "vite";

/** Bundles the command into one file that needs nothing but Node. The app is built by vite.config.ts. */
export default defineConfig({
    publicDir: false,
    build: {
        ssr: "bin/avro-docs.ts",
        outDir: "dist",
        // dist/app holds the built app.
        emptyOutDir: false,
        target: "node22",
        rolldownOptions: {
            output: { entryFileNames: "cli.js" },
        },
    },
    // The package has no dependencies, so everything but Node itself goes into the file.
    ssr: { noExternal: true },
});
