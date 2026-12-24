export type NamedKind = "record" | "enum" | "fixed";

/** A parsed JSON object. Schema files are user input, so every property is checked before use. */
export interface JsonObject {
    readonly [key: string]: unknown;
}

export interface NamedDefinition {
    kind: NamedKind;
    fullName: string;
    /** Empty when the type has no namespace. */
    namespace: string;
    /** Simple name, without the namespace. */
    name: string;
    schema: JsonObject;
}

export function isObject(value: unknown): value is JsonObject {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function stringOrEmpty(value: unknown): string {
    return typeof value === "string" ? value : "";
}
