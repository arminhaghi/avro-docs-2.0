/** Name resolution as described in the "Names" section of the Avro specification. */

const primitiveNames = new Set(["null", "boolean", "int", "long", "float", "double", "bytes", "string"]);

export interface ResolvedName {
    fullName: string;
    namespace: string;
    name: string;
}

export function isPrimitiveName(name: string): boolean {
    return primitiveNames.has(name);
}

/**
 * Resolves the name of a named type definition.
 * A dotted name is already a full name and the namespace is ignored. Otherwise the type's own
 * namespace applies ("" means none), and without one the enclosing namespace is inherited.
 */
export function resolveName(name: string, namespace: unknown, enclosingNamespace: string): ResolvedName {
    const lastDot = name.lastIndexOf(".");
    if (lastDot >= 0) {
        return { fullName: name, namespace: name.slice(0, lastDot), name: name.slice(lastDot + 1) };
    }
    const ownNamespace = typeof namespace === "string" ? namespace : enclosingNamespace;
    return {
        fullName: ownNamespace ? `${ownNamespace}.${name}` : name,
        namespace: ownNamespace,
        name,
    };
}

/** Full name meant by a (non-primitive) type that is written as a name string. */
export function resolveReference(reference: string, enclosingNamespace: string): string {
    if (reference.includes(".") || !enclosingNamespace) {
        return reference;
    }
    return `${enclosingNamespace}.${reference}`;
}
