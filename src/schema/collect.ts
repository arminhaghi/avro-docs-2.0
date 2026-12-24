import { isPrimitiveName, resolveName, resolveReference } from "./names";
import { isObject, JsonObject, NamedDefinition } from "./types";

/** The definition, if the value defines a record, enum or fixed type. */
export function toNamedDefinition(value: unknown, enclosingNamespace: string): NamedDefinition | undefined {
    if (!isObject(value)) {
        return undefined;
    }
    const { type, name, namespace } = value;
    if (type !== "record" && type !== "enum" && type !== "fixed") {
        return undefined;
    }
    if (typeof name !== "string" || !name) {
        return undefined;
    }
    return { ...resolveName(name, namespace, enclosingNamespace), kind: type, schema: value };
}

export function fieldsOf(record: NamedDefinition): JsonObject[] {
    const { fields } = record.schema;
    return Array.isArray(fields) ? fields.filter(isObject) : [];
}

/** Words that say what kind of type an object describes, and so are not names of types. */
const complexKinds = new Set(["record", "enum", "fixed", "array", "map"]);

/** Visits every type in a schema: what it defines, and the full names it refers to. */
function walkSchema(
    schema: unknown,
    onDefinition: (definition: NamedDefinition) => void,
    onReference: (fullName: string) => void,
): void {
    const walk = (node: unknown, namespace: string): void => {
        if (typeof node === "string") {
            if (!isPrimitiveName(node) && !complexKinds.has(node)) {
                onReference(resolveReference(node, namespace));
            }
            return;
        }
        if (Array.isArray(node)) {
            node.forEach(branch => walk(branch, namespace));
            return;
        }
        if (!isObject(node)) {
            return;
        }

        const definition = toNamedDefinition(node, namespace);
        if (definition) {
            onDefinition(definition);
            if (definition.kind === "record") {
                fieldsOf(definition).forEach(field => walk(field.type, definition.namespace));
            }
        } else if (node.type === "array") {
            walk(node.items, namespace);
        } else if (node.type === "map") {
            walk(node.values, namespace);
        } else {
            walk(node.type, namespace);
        }
    };

    walk(schema, "");
}

/** Every named type defined anywhere in a schema, by full name. The first definition of a name wins. */
export function collectNamedTypes(schema: unknown): Map<string, NamedDefinition> {
    const found = new Map<string, NamedDefinition>();
    walkSchema(schema, definition => {
        if (!found.has(definition.fullName)) {
            found.set(definition.fullName, definition);
        }
    }, () => undefined);
    return found;
}

/**
 * The full names a schema uses but defines nowhere in itself. There should be none: a schema file
 * has no way to import another. Where in the file a name is defined is not checked.
 */
export function findUndefinedNames(schema: unknown): string[] {
    const defined = new Set<string>();
    const used = new Set<string>();
    walkSchema(schema, definition => defined.add(definition.fullName), fullName => used.add(fullName));
    return Array.from(used).filter(fullName => !defined.has(fullName));
}
