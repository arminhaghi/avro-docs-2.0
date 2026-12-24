import avro from "avsc";
import { describe, expect, it } from "vitest";
import { collectNamedTypes } from "./collect";
import { standaloneSchema } from "./standalone";

const record = (name: string, fields: unknown[], extra: object = {}) => ({ type: "record", name, ...extra, fields });
const field = (name: string, type: unknown) => ({ name, type });
const array = (items: unknown) => ({ type: "array", items });
const map = (values: unknown) => ({ type: "map", values });
const fixed = (name: string, extra: object = {}) => ({ type: "fixed", name, ...extra, size: 4 });

const deepFreeze = <T>(value: T): T => {
    if (typeof value === "object" && value !== null) {
        Object.values(value).forEach(deepFreeze);
        Object.freeze(value);
    }
    return value;
};

/** Extracts a type, checking that an Avro parser accepts the result and finds no new names in it. */
const extract = (schema: unknown, fullName: string) => {
    const result = standaloneSchema(deepFreeze(schema), fullName);
    const registry: Record<string, unknown> = {};
    avro.Type.forSchema(result as avro.Schema, { registry } as never);
    const names = Array.from(collectNamedTypes(result).keys());
    expect(Object.keys(registry).filter(name => names.includes(name)).sort()).toEqual([...names].sort());
    expect(Array.from(collectNamedTypes(schema).keys())).toEqual(expect.arrayContaining(names));
    expect(names[0]).toBe(fullName);
    return result;
};

describe("standaloneSchema", () => {
    it("writes out a type defined elsewhere in the file where it is first used, and only there", () => {
        const hash = fixed("Hash");
        const schema = record("Top", [
            field("first", hash),
            field("picked", record("Picked", [
                field("a", ["null", "Hash"]),
                field("b", "Hash"),
                field("c", array(map("com.example.Hash"))),
            ])),
        ], { namespace: "com.example" });

        expect(extract(schema, "com.example.Picked")).toEqual(record("Picked", [
            field("a", ["null", hash]),
            field("b", "Hash"),
            field("c", array(map("com.example.Hash"))),
        ], { namespace: "com.example" }));
    });

    it("goes through what it writes out, in Avro order", () => {
        const schema = record("Top", [
            field("leaf", fixed("Leaf")),
            field("mid", record("Mid", [field("leaf", "Leaf")])),
            field("picked", record("Picked", [field("mid", "Mid"), field("leaf", "Leaf")])),
        ], { namespace: "com.example" });

        expect(extract(schema, "com.example.Picked")).toEqual(record("Picked", [
            field("mid", record("Mid", [field("leaf", fixed("Leaf"))])),
            field("leaf", "Leaf"),
        ], { namespace: "com.example" }));
    });

    it("states an inherited namespace after the name, and only where it would otherwise be lost", () => {
        const schema = record("Top", [
            field("picked", record("Picked", [field("own", fixed("Inner"))])),
        ], { namespace: "com.example" });

        const result = extract(schema, "com.example.Picked")!;

        expect(Object.keys(result)).toEqual(["type", "name", "namespace", "fields"]);
        expect(result.namespace).toBe("com.example");
        expect(result.fields).toEqual([field("own", fixed("Inner"))]);
    });

    it("states the namespace of a type that moves into another one, and adds none that is there already", () => {
        const schema = record("Top", [
            field("far", record("Far", [field("shared", fixed("Shared"))], { namespace: "com.far" })),
            field("dotted", fixed("com.dotted.Code")),
            field("home", fixed("Home")),
            field("picked", record("Picked", [
                field("far", "com.far.Far"),
                field("code", "com.dotted.Code"),
                field("home", "com.example.Home"),
            ], { namespace: "com.picked" })),
        ], { namespace: "com.example" });

        expect(extract(schema, "com.picked.Picked")).toEqual(record("Picked", [
            field("far", record("Far", [field("shared", fixed("Shared"))], { namespace: "com.far" })),
            field("code", fixed("com.dotted.Code")),
            field("home", fixed("Home", { namespace: "com.example" })),
        ], { namespace: "com.picked" }));
    });

    it("keeps a type without a namespace out of one", () => {
        const schema = record("Top", [
            field("code", fixed("Code")),
            field("picked", record("Picked", [field("code", "Code")])),
        ]);

        // At the top of a schema no namespace is what it inherits anyway.
        expect(extract(schema, "Picked")).toEqual(record("Picked", [field("code", fixed("Code"))]));
    });

    it("keeps the empty namespace of a type inside a namespace", () => {
        const picked = record("Picked", [field("code", fixed("Code"))], { namespace: "" });
        const schema = record("Top", [field("picked", picked)], { namespace: "com.example" });

        expect(extract(schema, "Picked")).toEqual(picked);
    });

    it("names, rather than repeats, a type that contains the one picked", () => {
        const schema = record("Top", [
            field("picked", record("Picked", [field("parent", ["null", "Top"])])),
        ], { namespace: "com.example" });

        expect(extract(schema, "com.example.Picked")).toEqual(record("Picked", [
            field("parent", ["null", record("Top", [field("picked", "Picked")], { namespace: "com.example" })]),
        ], { namespace: "com.example" }));
    });

    it("uses the full name where the short one would now mean another type", () => {
        const schema = record("Top", [
            field("picked", record("Picked", [field("parent", ["null", "com.example.Top"])], { namespace: "com.picked" })),
        ], { namespace: "com.example" });

        expect(extract(schema, "com.picked.Picked")).toEqual(record("Picked", [
            field("parent", ["null", record("Top", [field("picked", "com.picked.Picked")], { namespace: "com.example" })]),
        ], { namespace: "com.picked" }));
    });

    it.each([
        ["an enum", { type: "enum", name: "Colour", doc: "A colour.", symbols: ["RED"], default: "RED" }],
        ["a fixed", { type: "fixed", name: "Colour", size: 3, logicalType: "example" }],
    ])("extracts %s type with all its attributes", (_kind, definition) => {
        const schema = record("Top", [field("colour", definition)], { namespace: "com.example" });

        expect(extract(schema, "com.example.Colour")).toEqual({ ...definition, namespace: "com.example" });
    });

    it("leaves a name the file does not define as it is", () => {
        const schema = record("Top", [field("picked", record("Picked", [field("x", "Nowhere")]))]);

        expect(standaloneSchema(schema, "Picked")).toEqual(record("Picked", [field("x", "Nowhere")]));
    });

    it("has nothing for a type the file does not define", () => {
        expect(standaloneSchema(record("Top", []), "Nope")).toBeUndefined();
    });
});
