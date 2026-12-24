import * as fs from "node:fs";
import { createServer, IncomingMessage, ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import type { SiteInfo } from "../src/schema/siteInfo";
import { CommandError, COMMAND } from "./command";
import { withTitle } from "./page";
import { assertSchemaFolder, isSkippedFolder, loadSchemas, statIfPresent, warningReporter } from "./schemaFiles";
import { answerSchemaRequest, contentType, requestSegments, send, sendNotFound } from "./schemaRequests";

export interface ServeOptions {
    schemaFolder: string;
    appFolder: string;
    /** 0 picks a free port. */
    port: number;
    host: string;
    site?: SiteInfo;
    warn: (line: string) => void;
}

export interface Server {
    url: string;
    close: () => Promise<void>;
}

const eventsPath = `__${COMMAND}/events`;

/** Added to the page as it is served, so that the built app itself has no live reload in it. */
const reloadScript = `<script>new EventSource("./${eventsPath}").onmessage = () => location.reload();</script>`;

// Names that only ever mean this machine.
const isLoopback = (name: string): boolean => /^(.*\.)?localhost$|^127\.0\.0\.1$|^(::1|\[::1\])$/i.test(name);

/**
 * Whether a request was addressed to this machine by a name of its own. Without this, another website could
 * point its own name here (DNS rebinding) and have the visitor's browser read the schemas for it.
 */
function isLocalRequest(request: IncomingMessage): boolean {
    return isLoopback((request.headers.host ?? "").replace(/:\d*$/, ""));
}

function withReload(page: string): string {
    const end = page.lastIndexOf("</body>");
    return end < 0 ? page + reloadScript : page.slice(0, end) + reloadScript + page.slice(end);
}

/** Calls `onChange` shortly after something under the folder changes. */
function watchFolder(folder: string, onChange: () => void, warn: (line: string) => void): () => void {
    let timer: NodeJS.Timeout | undefined;
    let watcher: fs.FSWatcher | undefined;
    let failed = false;
    const fail = (error: unknown) => {
        if (!failed) {
            failed = true;
            warn(`Warning: Cannot watch for changes, so refresh the page to see them (${(error as Error).message})`);
        }
    };
    try {
        watcher = fs.watch(folder, { recursive: true }, (_event, changed) => {
            if (changed && changed.split(path.sep).slice(0, -1).some(isSkippedFolder)) {
                return;
            }
            // Saving one file can raise several events.
            clearTimeout(timer);
            timer = setTimeout(onChange, 100);
        });
        watcher.on("error", fail);
    } catch (error) {
        fail(error);
    }
    return () => {
        clearTimeout(timer);
        watcher?.close();
    };
}

/** Serves the app and the schemas of a folder, and reloads open pages when a schema changes. */
export async function startServer({ schemaFolder, appFolder, port, host, site = {}, warn }: ServeOptions): Promise<Server> {
    assertSchemaFolder(schemaFolder);
    const appPage = path.join(appFolder, "index.html");
    if (!statIfPresent(appPage)) {
        throw new CommandError(`The prebuilt app is missing from ${appFolder}.`);
    }

    const pages = new Set<ServerResponse>();
    // A preview bound to any other address was exposed on purpose, under whatever names lead to it.
    const localOnly = isLoopback(host);

    const answer = (request: IncomingMessage, response: ServerResponse): void => {
        if (localOnly && !isLocalRequest(request)) {
            send(request, response, 403, contentType(".txt"), "Forbidden: this preview only answers to localhost\n");
            return;
        }
        if (request.method !== "GET" && request.method !== "HEAD") {
            response.setHeader("Allow", "GET, HEAD");
            send(request, response, 405, contentType(".txt"), "Method not allowed\n");
            return;
        }
        const segments = requestSegments(request.url ?? "");
        if (!segments) {
            sendNotFound(request, response);
            return;
        }
        const name = segments.join("/");

        if (name === eventsPath) {
            response.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store" });
            if (request.method === "HEAD") {
                response.end();
                return;
            }
            response.write("retry: 1000\n\n");
            pages.add(response);
            response.on("close", () => pages.delete(response));
            return;
        }
        if (answerSchemaRequest(request, response, schemaFolder, site)) {
            return;
        }
        if (name === "" || name === "index.html") {
            const page = withTitle(fs.readFileSync(appPage, "utf8"), site.title);
            send(request, response, 200, contentType(appPage), withReload(page));
            return;
        }
        const file = path.resolve(appFolder, name);
        if (file.startsWith(path.resolve(appFolder) + path.sep) && statIfPresent(file)?.isFile()) {
            send(request, response, 200, contentType(file), fs.readFileSync(file));
        } else {
            sendNotFound(request, response);
        }
    };

    // Node would answer a request without a Host header itself, with 400; the check above should see it.
    const server = createServer({ requireHostHeader: !localOnly }, (request, response) => {
        try {
            answer(request, response);
        } catch (error) {
            warn(`Error: ${(error as Error).message}`);
            send(request, response, 500, contentType(".txt"), "Could not read the file\n");
        }
    });

    try {
        await new Promise<void>((resolve, reject) => {
            server.once("error", reject);
            server.listen(port, host, () => {
                server.off("error", reject);
                resolve();
            });
        });
    } catch (error) {
        throw new CommandError((error as NodeJS.ErrnoException).code === "EADDRINUSE"
            ? `Port ${port} is already in use. Choose another with --port.`
            : `Could not start the server: ${(error as Error).message}`);
    }

    const report = warningReporter(warn);
    let served: string | undefined;
    // Events also come for files that do not matter, so the schema files themselves are compared.
    const check = () => {
        try {
            const { files, warnings } = loadSchemas(schemaFolder);
            const next = JSON.stringify(files);
            if (next !== served) {
                served = next;
                report(warnings);
                pages.forEach(page => page.write("data: reload\n\n"));
            }
        } catch (error) {
            warn(`Error: ${(error as Error).message}`);
        }
    };
    const stopWatching = watchFolder(schemaFolder, check, warn);
    check();

    const address = server.address() as AddressInfo;
    // An address that means "every interface" is not one to open in a browser.
    const name = host === "0.0.0.0" || host === "::" ? "localhost" : host.includes(":") ? `[${host}]` : host;

    return {
        url: `http://${name}:${address.port}/`,
        close: () => new Promise(resolve => {
            stopWatching();
            server.close(() => resolve());
            server.closeAllConnections();
        }),
    };
}
