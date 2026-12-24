import { resolveName } from "./names";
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

/** Every named type defined anywhere in a schema, by full name. The first definition of a name wins. */
export function collectNamedTypes(schema: unknown): Map<string, NamedDefinition> {
    const found = new Map<string, NamedDefinition>();

    const walk = (node: unknown, namespace: string): void => {
        if (Array.isArray(node)) {
            node.forEach(branch => walk(branch, namespace));
            return;
        }
        if (!isObject(node)) {
            return;
        }

        const definition = toNamedDefinition(node, namespace);
        if (definition) {
            if (!found.has(definition.fullName)) {
                found.set(definition.fullName, definition);
            }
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
    return found;
}
