import * as fs from "node:fs";
import path from "node:path";
import avro from "avsc";
import { describe, expect, it } from "vitest";
import { collectNamedTypes } from "../src/schema/collect";
import { resolveReference } from "../src/schema/names";
import { standaloneSchema } from "../src/schema/standalone";
import { isObject } from "../src/schema/types";

// Tests run from the root of the project. Only the sample set that ships with the project is checked:
// a copy of the project that replaces the samples with its own schemas has nothing to check here.
const schemaDirectory = "./samples/com/example/movies";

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

    it("have every nested type extracted as a schema that is valid on its own, under the same names", () => {
        let checked = 0;
        for (const { file, schema } of samples) {
            const definitions = collectNamedTypes(schema);
            const before = JSON.stringify(schema);
            for (const [fullName, { schema: nested }] of definitions) {
                if (nested === schema) {
                    continue;
                }
                const context = `${fullName} from ${file}`;
                const result = standaloneSchema(schema, fullName)!;
                const registry: Record<string, unknown> = {};
                expect(() => avro.Type.forSchema(result as avro.Schema, { registry } as never), context).not.toThrow();

                // The parser knows each type of the result by the name it has in the file.
                const extracted = collectNamedTypes(result);
                expect(extracted.keys().next().value, context).toBe(fullName);
                for (const name of extracted.keys()) {
                    expect(definitions.has(name), context).toBe(true);
                    expect(registry[name], `${name} in ${context}`).toBeDefined();
                    expect(writtenOut(name, extracted), `${name} in ${context}`).toEqual(writtenOut(name, definitions));
                }
                checked++;
            }
            expect(JSON.stringify(schema)).toBe(before);
        }
        expect(checked).toBeGreaterThan(0);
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
