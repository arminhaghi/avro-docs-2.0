/** Answers requests for schemas straight from their folder, for `serve` and for the dev server. */
import * as fs from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";
import type { SiteInfo } from "../src/schema/siteInfo";
import { INDEX_FILE } from "./command";
import { findSchemaFiles, indexJson, loadSchemas } from "./schemaFiles";

const contentTypes: Record<string, string> = {
    ".avsc": "application/json; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".html": "text/html; charset=utf-8",
    ".ico": "image/x-icon",
    ".js": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".txt": "text/plain; charset=utf-8",
};

export function contentType(file: string): string {
    return contentTypes[path.extname(file).toLowerCase()] ?? "application/octet-stream";
}

/** The decoded parts of a request's path, or undefined if it tries to step out of where it starts. */
export function requestSegments(url: string): string[] | undefined {
    let decoded: string;
    try {
        decoded = decodeURIComponent(url.split("?")[0]);
    } catch {
        return undefined;
    }
    const segments = decoded.split("/").slice(1);
    return segments.some(segment => segment === "." || segment === ".." || segment.includes("\0")) ? undefined : segments;
}

export function send(
    request: IncomingMessage, response: ServerResponse, status: number, type: string, body: string | Buffer,
): void {
    response.writeHead(status, {
        "Content-Type": type,
        "Content-Length": Buffer.byteLength(body),
        "Cache-Control": "no-store",
    });
    response.end(request.method === "HEAD" ? undefined : body);
}

export function sendNotFound(request: IncomingMessage, response: ServerResponse): void {
    send(request, response, 404, contentTypes[".txt"], "Not found\n");
}

/** Answers if the request is for the schema list or a schema file, and says whether it did. */
export function answerSchemaRequest(
    request: IncomingMessage, response: ServerResponse, schemaFolder: string, site?: SiteInfo,
): boolean {
    if (request.method !== "GET" && request.method !== "HEAD") {
        return false;
    }
    const [first, ...rest] = requestSegments(request.url ?? "") ?? [];

    if (first === INDEX_FILE && rest.length === 0) {
        send(request, response, 200, contentType(INDEX_FILE), indexJson(loadSchemas(schemaFolder).entries, site));
    } else if (first === "avro") {
        const file = rest.join("/");
        // Only a file that a build would copy is served, which also keeps every path inside the folder.
        if (findSchemaFiles(schemaFolder).includes(file)) {
            send(request, response, 200, contentType(file), fs.readFileSync(path.join(schemaFolder, file)));
        } else {
            sendNotFound(request, response);
        }
    } else {
        return false;
    }
    return true;
}
