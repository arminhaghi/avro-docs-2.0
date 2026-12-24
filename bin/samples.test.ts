import * as fs from "node:fs";
import path from "node:path";
import avro from "avsc";
import { describe, expect, it } from "vitest";
import { collectNamedTypes } from "../src/schema/collect";
import { resolveReference } from "../src/schema/names";
import { isObject } from "../src/schema/types";

// Tests run from the root of the project. Only the sample set that ships with the project is checked:
// a copy of the project that replaces the samples with its own schemas has nothing to check here.
const schemaDirectory = "./public/avro/com/example/movies";

const samples = !fs.existsSync(schemaDirectory) ? [] : fs.readdirSync(schemaDirectory, { recursive: true, encoding: "utf8" })
    .filter(file => file.endsWith(".avsc"))
    .sort()
    .map(file => ({ file, schema: JSON.parse(fs.readFileSync(path.join(schemaDirectory, file), "utf8")) }));

/**
 * One form for a named type however a file wrote it: every type it uses is written out in full,
 * except where it contains itself, and names are full names.
 */
function writtenOut(fullName: string, definitions: ReturnType<typeof collectNamedTypes>, path: string[] = []): unknown {
    const definition = definitions.get(fullName);
    if (!definition || path.includes(fullName)) {
        return fullName;
    }
    const within = [...path, fullName];
    const expand = (type: unknown): unknown => {
        if (typeof type === "string") {
            return writtenOut(resolveReference(type, definition.namespace), definitions, within);
        }
        if (Array.isArray(type)) {
            return type.map(expand);
        }
        if (!isObject(type)) {
            return type;
        }
        if (typeof type.name === "string") {
            const nested = [...definitions.values()].find(other => other.schema === type);
            return nested ? writtenOut(nested.fullName, definitions, within) : type;
        }
        const key = type.type === "array" ? "items" : type.type === "map" ? "values" : "type";
        return { ...type, [key]: expand(type[key]) };
    };
    const { fields, ...rest } = definition.schema;
    return {
        ...rest,
        name: fullName,
        namespace: undefined,
        fields: Array.isArray(fields) ? fields.map(field => ({ ...field, type: expand(field.type) })) : undefined,
    };
}

describe.skipIf(samples.length === 0)("sample schemas", () => {
    // Each file is parsed on its own, so it has to define every type it uses before using it.
    it.each(samples)("$file is a valid Avro schema by itself", ({ schema }) => {
        expect(() => avro.Type.forSchema(schema)).not.toThrow();
    });

    it("define a type the same way wherever its name appears", () => {
        const first = new Map<string, { file: string; definition: unknown }>();
        for (const { file, schema } of samples) {
            const definitions = collectNamedTypes(schema);
            for (const fullName of definitions.keys()) {
                const definition = writtenOut(fullName, definitions);
                const earlier = first.get(fullName);
                if (earlier) {
                    expect(definition, `${fullName} in ${file} and ${earlier.file}`).toEqual(earlier.definition);
                } else {
                    first.set(fullName, { file, definition });
                }
            }
        }
    });
});
