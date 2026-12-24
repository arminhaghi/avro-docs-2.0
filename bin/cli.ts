import * as fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { buildSite } from "./build";
import { COMMAND, Io } from "./command";
import { startServer } from "./serve";

const DEFAULT_PORT = 4173;
const DEFAULT_HOST = "localhost";

const help = `Turns a folder of Apache Avro schemas (.avsc) into a static documentation site.

Usage:
  ${COMMAND} build --schemas <folder> --out <folder> [--strict]
  ${COMMAND} serve --schemas <folder> [--port <number>] [--host <name>]
  ${COMMAND} --help | --version

Commands:
  build    Write the site to a folder, ready for any static host
  serve    Preview the site, reloading the page when a schema changes

Options:
  -s, --schemas <folder>  Folder of .avsc files, searched with its sub-folders
  -o, --out <folder>      build: folder to write to (new, empty or an earlier build)
      --strict            build: exit with code 1 if there are warnings
  -p, --port <number>     serve: port to listen on (default ${DEFAULT_PORT})
      --host <name>       serve: host name or address to listen on (default ${DEFAULT_HOST})
  -h, --help              Show this help
  -v, --version           Show the version

Example:
  ${COMMAND} build --schemas ./schemas --out ./site`;

const options = {
    schemas: { type: "string", short: "s" },
    out: { type: "string", short: "o" },
    strict: { type: "boolean" },
    port: { type: "string", short: "p" },
    host: { type: "string" },
    help: { type: "boolean", short: "h" },
    version: { type: "boolean", short: "v" },
} as const;

const commandOptions: Record<string, string[] | undefined> = {
    build: ["schemas", "out", "strict"],
    serve: ["schemas", "port", "host"],
};

// The package.json that ships with the command, one folder above it both built and not.
function readVersion(): string {
    const packageFile = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "package.json");
    return JSON.parse(fs.readFileSync(packageFile, "utf8")).version;
}

function parse(args: string[]) {
    return parseArgs({ args, options, allowPositionals: true });
}

/** Runs the command and returns its exit code. `serve` returns once the server is up. */
export async function main(argv: string[], io: Io): Promise<number> {
    const usageError = (message: string): number => {
        io.err(`Error: ${message}`);
        io.err(`Run "${COMMAND} --help" for usage.`);
        return 2;
    };

    let parsed: ReturnType<typeof parse>;
    try {
        parsed = parse(argv);
    } catch (error) {
        // Node goes on to explain how to pass a value that starts with a dash; the first sentence is enough.
        const [first] = (error as Error).message.split(/\.\s|\n/);
        return usageError(`${first.replace(/\.$/, "")}.`);
    }
    const { values, positionals } = parsed;

    if (values.help || argv.length === 0) {
        io.out(help);
        return 0;
    }
    if (values.version) {
        io.out(readVersion());
        return 0;
    }

    const [command, extra] = positionals;
    if (command === undefined) {
        return usageError("Missing command.");
    }
    const allowed = commandOptions[command];
    if (!allowed) {
        return usageError(`Unknown command '${command}'.`);
    }
    if (extra !== undefined) {
        return usageError(`Unexpected argument '${extra}'.`);
    }
    const stray = Object.keys(values).find(name => !allowed.includes(name));
    if (stray) {
        return usageError(`Option '--${stray}' cannot be used with '${command}'.`);
    }
    const { schemas, out, strict, port = String(DEFAULT_PORT), host } = values;
    if (!schemas) {
        return usageError("Missing required option '--schemas <folder>'.");
    }
    if (command === "build" && !out) {
        return usageError("Missing required option '--out <folder>'.");
    }
    if (!/^\d+$/.test(port) || Number(port) > 65535) {
        return usageError(`Invalid port '${port}'.`);
    }
    const schemaFolder = path.resolve(schemas);

    try {
        if (command === "serve") {
            const { url } = await startServer({
                schemaFolder,
                appFolder: io.appFolder,
                port: Number(port),
                host: host || DEFAULT_HOST,
                warn: io.err,
            });
            io.out(`Serving the schemas in ${schemaFolder} at ${url}`);
            io.out("Press Ctrl+C to stop.");
            return 0;
        }

        const outFolder = path.resolve(out!);
        const { total, indexed, warnings } = buildSite({ schemaFolder, outFolder, appFolder: io.appFolder });
        warnings.forEach(warning => io.err(`Warning: ${warning}`));
        io.out(`Indexed ${indexed} of ${total} schema files. The site was written to ${outFolder}`);
        if (strict && warnings.length > 0) {
            io.err("Error: There were warnings and --strict was given. The site was still written.");
            return 1;
        }
        return 0;
    } catch (error) {
        io.err(`Error: ${(error as Error).message}`);
        return 1;
    }
}
