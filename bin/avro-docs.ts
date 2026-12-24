#!/usr/bin/env node
import path from "node:path";
import { fileURLToPath } from "node:url";
import { main } from "./cli";

process.exitCode = await main(process.argv.slice(2), {
    out: line => console.log(line),
    err: line => console.error(line),
    // The build puts the prebuilt app next to the bundled command.
    appFolder: path.join(path.dirname(fileURLToPath(import.meta.url)), "app"),
});
