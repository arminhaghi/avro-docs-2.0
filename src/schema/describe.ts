import { StringExtentions } from "../utils/StringExtentions";
import { toNamedDefinition } from "./collect";
import { isPrimitiveName, resolveReference } from "./names";
import type { SchemaIndex } from "./schemaIndex";
import { isObject, JsonObject, NamedDefinition, NamedKind, stringOrEmpty } from "./types";

export type TypeKind = NamedKind | "null" | "primitive" | "logical" | "array" | "map" | "union" | "reference" | "unknown";

export interface LabelPart {
    text: string;
    link?: string;
}

export interface TypeDescription {
    kind: TypeKind;
    /** The label, split so that each named type inside it can carry its own link. */
    parts: LabelPart[];
    tooltip: string;
    /** Only for unions. */
    branches?: TypeDescription[];
}

export interface SchemaContext {
    /** Full name of the top-level type of the file being viewed. */
    sourceName: string;
    /** Named types defined in that file. */
    definitions: ReadonlyMap<string, NamedDefinition>;
    /** Top-level types of all files. */
    index: SchemaIndex;
}

const primitiveTooltips: { [name: string]: string } = {
    null: "no value",
    boolean: "a binary value",
    int: "32-bit signed integer",
    long: "64-bit signed integer",
    float: "single precision (32-bit) IEEE 754 floating-point number",
    double: "double precision (64-bit) IEEE 754 floating-point number",
    bytes: "sequence of 8-bit unsigned bytes",
    string: "unicode character sequence",
};

export function linkTo(fullName: string, context: SchemaContext): string | undefined {
    if (context.definitions.has(fullName)) {
        return `/${fullName}?source=${context.sourceName}`;
    }
    return context.index.has(fullName) ? `/${fullName}` : undefined;
}

export function logicalTypeLabel(schema: JsonObject): string | undefined {
    const { logicalType, precision, scale } = schema;
    if (typeof logicalType !== "string" || !logicalType) {
        return undefined;
    }
    if (logicalType === "decimal" && typeof precision === "number") {
        return `decimal(${precision}, ${typeof scale === "number" ? scale : 0})`;
    }
    return logicalType;
}

const unknownType = (): TypeDescription => ({ kind: "unknown", parts: [{ text: "TYPE IS UNKNOWN" }], tooltip: "" });

function describeDefinition(definition: NamedDefinition, context: SchemaContext): TypeDescription {
    const { kind, name, fullName, schema } = definition;
    const logical = kind === "fixed" ? logicalTypeLabel(schema) : undefined;
    return {
        kind,
        parts: [{ text: logical ?? name, link: linkTo(fullName, context) }],
        tooltip: logical
            ? `Logical type on FIXED ${name}`
            : StringExtentions.truncateWithEllipsis(stringOrEmpty(schema.doc), 500),
    };
}

function describeName(written: string, namespace: string, context: SchemaContext): TypeDescription {
    if (isPrimitiveName(written)) {
        return {
            kind: written === "null" ? "null" : "primitive",
            parts: [{ text: written.toUpperCase() }],
            tooltip: primitiveTooltips[written],
        };
    }

    const fullName = resolveReference(written, namespace);
    const definition = context.definitions.get(fullName);
    if (definition) {
        return describeDefinition(definition, context);
    }

    const entry = context.index.get(fullName);
    if (entry) {
        return { kind: entry.type, parts: [{ text: entry.name, link: linkTo(fullName, context) }], tooltip: fullName };
    }

    return { kind: "reference", parts: [{ text: written }], tooltip: "" };
}

function describeContainer(kind: "array" | "map", inner: TypeDescription): TypeDescription {
    return {
        kind,
        parts: [{ text: `${kind.toUpperCase()}<` }, ...inner.parts, { text: ">" }],
        tooltip: inner.tooltip,
    };
}

function describeUnion(branches: TypeDescription[]): TypeDescription {
    if (!branches.length) {
        return unknownType();
    }
    return {
        kind: "union",
        parts: branches.flatMap((branch, i) => i ? [{ text: " | " }, ...branch.parts] : branch.parts),
        tooltip: "one of several types",
        branches,
    };
}

/** Describes any type for display. `namespace` is that of the enclosing named type. */
export function describeType(type: unknown, namespace: string, context: SchemaContext): TypeDescription {
    if (typeof type === "string") {
        return describeName(type, namespace, context);
    }
    if (Array.isArray(type)) {
        return describeUnion(type.map(branch => describeType(branch, namespace, context)));
    }
    if (!isObject(type)) {
        return unknownType();
    }

    const definition = toNamedDefinition(type, namespace);
    if (definition) {
        return describeDefinition(definition, context);
    }
    if (type.type === "array") {
        return describeContainer("array", describeType(type.items, namespace, context));
    }
    if (type.type === "map") {
        return describeContainer("map", describeType(type.values, namespace, context));
    }

    // Anything else wraps another type, e.g. {"type": "string", "avro.java.string": "String"}.
    const base = describeType(type.type, namespace, context);
    const logical = logicalTypeLabel(type);
    if (!logical) {
        return base;
    }
    const baseName = base.parts.map(part => part.text).join("");
    return {
        kind: "logical",
        parts: [{ text: logical }],
        tooltip: `Logical type on ${baseName}: ${base.tooltip}`,
    };
}
