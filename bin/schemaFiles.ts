import * as fs from "node:fs";
import path from "node:path";
import { buildIndex, IndexEntry, SchemaFile } from "../src/schema/schemaIndex";
import type { SiteInfo } from "../src/schema/siteInfo";
import { CommandError } from "./command";

export interface Schemas {
    files: SchemaFile[];
    entries: IndexEntry[];
    warnings: string[];
}

const errorCode = (error: unknown): string | undefined => (error as NodeJS.ErrnoException).code;

export function statIfPresent(file: string): fs.Stats | undefined {
    try {
        return fs.statSync(file);
    } catch (error) {
        if (["ENOENT", "ENOTDIR", "ELOOP"].includes(errorCode(error) ?? "")) {
            return undefined;
        }
        throw error;
    }
}

/** Whether two results are for one file on disk, however its path was written. */
export function isSameFile(a: fs.Stats | undefined, b: fs.Stats | undefined): boolean {
    return !!a && !!b && a.dev === b.dev && a.ino === b.ino;
}

export function assertSchemaFolder(folder: string): void {
    const stats = statIfPresent(folder);
    if (!stats) {
        throw new CommandError(`The schema folder ${folder} does not exist.`);
    }
    if (!stats.isDirectory()) {
        throw new CommandError(`The schema folder ${folder} is not a folder.`);
    }
}

export function isSkippedFolder(name: string): boolean {
    return name === "node_modules" || name.startsWith(".");
}

// A file or folder can be removed while it is being looked at; it is then left out.
function unlessRemoved<T>(read: () => T[]): T[] {
    try {
        return read();
    } catch (error) {
        if (errorCode(error) === "ENOENT") {
            return [];
        }
        throw error;
    }
}

/**
 * The .avsc files under a folder, as paths relative to it with "/" separators.
 * `skip` is a folder to leave out, for an output folder that is inside the schema folder.
 */
export function findSchemaFiles(folder: string, skip?: string): string[] {
    const skipped = skip === undefined ? undefined : statIfPresent(skip);
    const walk = (directory: string, prefix: string): string[] =>
        unlessRemoved(() => fs.readdirSync(directory, { withFileTypes: true })).flatMap(entry => {
            const fullPath = path.join(directory, entry.name);
            if (entry.isDirectory()) {
                const leftOut = isSkippedFolder(entry.name) || (skipped && isSameFile(statIfPresent(fullPath), skipped));
                return leftOut ? [] : walk(fullPath, `${prefix}${entry.name}/`);
            }
            // A link counts if it leads to a file, so linked folders are never followed.
            const isFile = entry.isFile() || (entry.isSymbolicLink() && !!statIfPresent(fullPath)?.isFile());
            return isFile && entry.name.endsWith(".avsc") ? [`${prefix}${entry.name}`] : [];
        });
    return walk(folder, "");
}

/** Reads the schema files of a folder and lists their types, with what is wrong with them. */
export function loadSchemas(folder: string, skip?: string): Schemas {
    const files = findSchemaFiles(folder, skip).flatMap(file =>
        unlessRemoved(() => [{ path: file, content: fs.readFileSync(path.join(folder, file), "utf8") }]));
    const { entries, warnings } = buildIndex(files);
    if (files.length === 0) {
        warnings.push(`No .avsc files were found in ${folder}`);
    }
    return { files, entries, warnings };
}

export function indexJson(entries: IndexEntry[], { title, repoUrl, release }: SiteInfo = {}): string {
    // A key without a value is not written, so the file only has what was set.
    return `${JSON.stringify({ title, repoUrl, release, schemas: entries }, null, 2)}\n`;
}

/** Prints warnings, but not the same ones twice in a row: a server reads the schemas many times. */
export function warningReporter(print: (line: string) => void): (warnings: string[]) => void {
    let last = "";
    return warnings => {
        const next = warnings.join("\n");
        if (next !== last) {
            last = next;
            warnings.forEach(warning => print(`Warning: ${warning}`));
        }
    };
}
