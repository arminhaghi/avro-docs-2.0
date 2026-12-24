import { collectNamedTypes, toNamedDefinition } from "./collect";
import { isPrimitiveName, resolveName, resolveReference } from "./names";
import { isObject, JsonObject, NamedDefinition } from "./types";

/**
 * The definition of one type of a file as a schema that is valid on its own: each type it uses but
 * the file defines elsewhere is written out where it is first used. Every type keeps its full name.
 * The loaded schema is not modified. Undefined if the file does not define the type.
 */
export function standaloneSchema(schema: unknown, fullName: string): JsonObject | undefined {
    const definitions = collectNamedTypes(schema);
    const emitted = new Set<string>();

    // In the functions below, `namespace` is that of the named type being written into ("" at the top).
    const define = (definition: NamedDefinition, namespace: string): JsonObject => {
        emitted.add(definition.fullName);
        const { kind, schema: original } = definition;
        const entries: [string, unknown][] = Object.entries(original).map(([key, value]) => [
            key,
            kind === "record" && key === "fields" && Array.isArray(value)
                ? value.map(field => isObject(field) ? { ...field, type: write(field.type, definition.namespace) } : field)
                : value,
        ]);

        // A namespace that was inherited has to be stated if the type would now inherit another.
        if (resolveName(String(original.name), original.namespace, namespace).fullName === definition.fullName) {
            return Object.fromEntries(entries);
        }
        const stated = entries.filter(([key]) => key !== "namespace");
        stated.splice(stated.findIndex(([key]) => key === "name") + 1, 0, ["namespace", definition.namespace]);
        return Object.fromEntries(stated);
    };

    const write = (type: unknown, namespace: string): unknown => {
        if (typeof type === "string") {
            const used = isPrimitiveName(type) ? undefined : definitions.get(resolveReference(type, namespace));
            return used && !emitted.has(used.fullName) ? define(used, namespace) : type;
        }
        if (Array.isArray(type)) {
            return type.map(branch => write(branch, namespace));
        }
        if (!isObject(type)) {
            return type;
        }

        const inline = toNamedDefinition(type, namespace);
        if (inline) {
            if (!emitted.has(inline.fullName)) {
                return define(inline, namespace);
            }
            // Already written out, so only its name goes here. (A type without a namespace has no
            // other name than its short one, even inside a namespace.)
            return inline.namespace === namespace ? inline.name : inline.fullName;
        }
        const key = type.type === "array" ? "items" : type.type === "map" ? "values" : "type";
        return { ...type, [key]: write(type[key], namespace) };
    };

    const root = definitions.get(fullName);
    return root && define(root, "");
}
