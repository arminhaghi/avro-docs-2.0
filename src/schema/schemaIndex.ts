/** The list of top-level types: built from the schema files, and read by the app as schema-index.json. */
import { findUndefinedNames, toNamedDefinition } from "./collect";
import { readSiteInfo, SiteInfo } from "./siteInfo";
import { isObject, NamedKind } from "./types";

export interface IndexEntry {
    fullName: string;
    namespace: string;
    name: string;
    type: NamedKind;
    /** Path of the schema file, relative to the schema folder, with "/" separators. */
    path: string;
}

export type SchemaIndex = ReadonlyMap<string, IndexEntry>;

export interface SchemaFile {
    path: string;
    content: string;
}

export const NO_NAMESPACE_LABEL = "(no namespace)";

// Plain code unit order, so the output does not depend on the machine's locale.
const compare = (a: string, b: string): number => a < b ? -1 : a > b ? 1 : 0;

export function buildIndex(files: SchemaFile[]): { entries: IndexEntry[]; warnings: string[] } {
    const entries = new Map<string, IndexEntry>();
    const warnings: string[] = [];

    for (const file of [...files].sort((a, b) => compare(a.path, b.path))) {
        let schema: unknown;
        try {
            schema = JSON.parse(file.content.replace(/^\uFEFF/, ""));
        } catch (error) {
            warnings.push(`Skipping ${file.path}: not valid JSON (${(error as Error).message})`);
            continue;
        }

        const definition = toNamedDefinition(schema, "");
        if (!definition) {
            warnings.push(`Skipping ${file.path}: the top level is not a named record, enum or fixed type`);
            continue;
        }

        const { fullName, namespace, name, kind } = definition;
        const existing = entries.get(fullName);
        if (existing) {
            warnings.push(`Skipping ${file.path}: ${fullName} is already defined in ${existing.path}`);
            continue;
        }
        entries.set(fullName, { fullName, namespace, name, type: kind, path: file.path });

        const missing = findUndefinedNames(schema);
        if (missing.length) {
            warnings.push(`${file.path} is not self-contained: it uses but does not define ${missing.join(", ")}`);
        }
    }

    return {
        entries: Array.from(entries.values())
            .sort((a, b) => compare(a.namespace, b.namespace) || compare(a.name, b.name)),
        warnings,
    };
}

const namedKinds: unknown[] = ["record", "enum", "fixed"] satisfies NamedKind[];

function isIndexEntry(value: unknown): value is IndexEntry {
    return isObject(value)
        && [value.fullName, value.namespace, value.name, value.path].every(property => typeof property === "string")
        && namedKinds.includes(value.type);
}

/** What a parsed schema-index.json holds, or undefined if the value is not a schema index. */
export function readSchemaIndex(value: unknown): { entries: IndexEntry[]; site: SiteInfo } | undefined {
    if (!isObject(value) || !Array.isArray(value.schemas) || !value.schemas.every(isIndexEntry)) {
        return undefined;
    }
    return { entries: value.schemas, site: readSiteInfo(value) };
}

export function createSchemaIndex(entries: IndexEntry[]): SchemaIndex {
    return new Map(entries.map(entry => [entry.fullName, entry]));
}

export function groupByNamespace(index: SchemaIndex): { label: string; entries: IndexEntry[] }[] {
    const groups = new Map<string, IndexEntry[]>();
    index.forEach(entry => {
        const label = entry.namespace || NO_NAMESPACE_LABEL;
        groups.set(label, [...(groups.get(label) ?? []), entry]);
    });
    return Array.from(groups, ([label, entries]) => ({ label, entries }));
}

/** `baseUrl` is where the app is served from, such as "./" or "/", with or without the slash. */
export function schemaUrl(baseUrl: string, path: string): string {
    return `${baseUrl.replace(/\/$/, "")}/avro/${path.split("/").map(encodeURIComponent).join("/")}`;
}
