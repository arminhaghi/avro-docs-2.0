import { describe, expect, it } from "vitest";
import { collectNamedTypes, findUndefinedNames, toNamedDefinition } from "./collect";
import { describeType, SchemaContext, TypeDescription } from "./describe";
import { resolveName, resolveReference } from "./names";
import { buildEnumRows, buildFieldRows, FieldRow } from "./rows";
import { buildIndex, createSchemaIndex, groupByNamespace, readSchemaIndex, schemaUrl } from "./schemaIndex";
import { checkLabel, checkRepoUrl } from "./siteInfo";

const record = (name: string, fields: unknown[], extra: object = {}) => ({ type: "record", name, fields, ...extra });
const field = (name: string, type: unknown, extra: object = {}) => ({ name, type, ...extra });
const array = (items: unknown) => ({ type: "array", items });
const map = (values: unknown) => ({ type: "map", values });
const fixed = (name: string, extra: object = {}) => ({ type: "fixed", name, size: 4, ...extra });

const contextFor = (schema: unknown): SchemaContext => ({
    sourceName: toNamedDefinition(schema, "")?.fullName ?? "",
    definitions: collectNamedTypes(schema),
});

const rowsFor = (schema: unknown): FieldRow[] => {
    const top = toNamedDefinition(schema, "");
    if (!top) {
        throw new Error("not a named type");
    }
    return buildFieldRows(top, contextFor(schema));
};

const label = (type: TypeDescription): string => type.parts.map(part => part.text).join("");
const links = (type: TypeDescription): (string | undefined)[] => type.parts.filter(p => p.link).map(p => p.link);

/** Describes `type` as written inside a record `com.example.Top` that also defines `others`. */
const describeIn = (type: unknown, others: unknown[] = []) => {
    const schema = record("Top", [field("a", type), ...others.map((o, i) => field(`o${i}`, o))], { namespace: "com.example" });
    return describeType(type, "com.example", contextFor(schema));
};

const deepFreeze = <T>(value: T): T => {
    if (typeof value === "object" && value !== null) {
        Object.values(value).forEach(deepFreeze);
        Object.freeze(value);
    }
    return value;
};

describe("name resolution", () => {
    it("treats a dotted name as the full name and ignores the namespace", () => {
        expect(resolveName("com.dotted.Full", "com.ignored", "com.outer"))
            .toEqual({ fullName: "com.dotted.Full", namespace: "com.dotted", name: "Full" });
    });

    it("uses the type's namespace, then the enclosing one", () => {
        expect(resolveName("A", "com.own", "com.outer").fullName).toBe("com.own.A");
        expect(resolveName("A", undefined, "com.outer").fullName).toBe("com.outer.A");
    });

    it("leaves the name alone when there is no namespace at all", () => {
        expect(resolveName("A", undefined, "")).toEqual({ fullName: "A", namespace: "", name: "A" });
        expect(resolveName("A", "", "com.outer").fullName).toBe("A");
    });

    it("resolves references against the enclosing namespace unless dotted", () => {
        expect(resolveReference("A", "com.outer")).toBe("com.outer.A");
        expect(resolveReference("com.x.A", "com.outer")).toBe("com.x.A");
        expect(resolveReference("A", "")).toBe("A");
    });

    it("passes the namespace of a dotted name on to nested types", () => {
        const schema = record("com.dotted.Full", [field("f", fixed("Inner"))]);
        expect(Array.from(collectNamedTypes(schema).keys())).toEqual(["com.dotted.Full", "com.dotted.Inner"]);
    });
});

describe("collectNamedTypes", () => {
    it("finds named types at any depth and in any combination", () => {
        const schema = record("Top", [
            field("a", array(["null", map(array(fixed("DeepFixed")))])),
            field("b", ["null", array(array({ type: "enum", name: "DeepEnum", symbols: ["X"] }))]),
            field("c", map(["null", record("Mid", [
                field("d", map(map(record("Leaf", [field("e", fixed("LeafFixed"))], { namespace: "com.leaf" })))),
            ])])),
        ], { namespace: "com.example" });

        expect(Array.from(collectNamedTypes(schema).keys()).sort()).toEqual([
            "com.example.DeepEnum",
            "com.example.DeepFixed",
            "com.example.Mid",
            "com.example.Top",
            "com.leaf.Leaf",
            "com.leaf.LeafFixed",
        ]);
    });

    it("registers a top-level fixed", () => {
        expect(collectNamedTypes(fixed("com.x.Hash")).get("com.x.Hash")?.kind).toBe("fixed");
    });
});

describe("findUndefinedNames", () => {
    it("finds nothing in a schema that defines every name it uses", () => {
        const schema = record("Top", [
            field("a", fixed("com.other.Hash")),
            field("b", "com.other.Hash"),
            field("c", ["null", "Top"]),
            field("d", map(array(record("Inner", [field("again", "Top"), field("self", "Inner")])))),
            field("e", { type: "string", logicalType: "uuid" }),
            field("f", { type: "array", items: "bytes" }),
        ], { namespace: "com.example" });

        expect(findUndefinedNames(schema)).toEqual([]);
    });

    it("lists each missing name once, wherever it is used", () => {
        const schema = record("Top", [
            field("a", "Missing"),
            field("b", ["null", "com.other.Gone"]),
            field("c", array(map("com.example.Missing"))),
            field("d", { type: "Wrapped" }),
        ], { namespace: "com.example" });

        expect(findUndefinedNames(schema)).toEqual(["com.example.Missing", "com.other.Gone", "com.example.Wrapped"]);
    });

    it("resolves names against the namespace of the type that uses them", () => {
        const schema = record("Top", [
            field("a", record("com.inner.Inner", [field("h", "Hash")])),
            field("b", fixed("Hash")),
        ], { namespace: "com.example" });

        expect(findUndefinedNames(schema)).toEqual(["com.inner.Hash"]);
    });
});

describe("recursive records", () => {
    const names = (rows: FieldRow[] | undefined) => rows?.map(row => row.name);

    it("does not expand a direct self-reference, but links it", () => {
        const rows = rowsFor(record("Node", [
            field("next", ["null", "Node"]),
            field("list", array("Node")),
        ], { namespace: "com.example" }));

        expect(rows.map(row => row.children)).toEqual([undefined, undefined]);
        expect(links(rows[1].type)).toEqual(["/com.example.Node?source=com.example.Node"]);
    });

    it("stops at indirect cycles through arrays", () => {
        const rows = rowsFor(record("A", [
            field("b", record("B", [field("back", array("A"))])),
        ], { namespace: "com.example" }));

        expect(names(rows[0].children)).toEqual(["back"]);
        expect(rows[0].children?.[0].children).toBeUndefined();
        expect(label(rows[0].children?.[0].type as TypeDescription)).toBe("ARRAY<A>");
    });

    it("stops at longer cycles through maps and unions", () => {
        const rows = rowsFor(record("A", [
            field("b", map(record("B", [
                field("c", ["null", record("C", [field("toA", "A"), field("toB", map(["null", "B"]))])]),
            ]))),
        ]));
        const c = rows[0].children?.[0].children;

        expect(names(c)).toEqual(["toA", "toB"]);
        expect(c?.map(row => row.children)).toEqual([undefined, undefined]);
    });

    it("still expands a record used by two sibling fields, with distinct row keys", () => {
        const rows = rowsFor(record("A", [
            field("x", record("B", [field("v", "int")])),
            field("y", "B"),
        ]));

        expect(names(rows[1].children)).toEqual(["v"]);
        expect(rows[0].children?.[0].key).not.toBe(rows[1].children?.[0].key);
    });
});

describe("child rows", () => {
    const inner = record("Inner", [field("v", "int")]);

    it("unwraps arrays, maps and unions with null down to one record", () => {
        const rows = rowsFor(record("Top", [
            field("a", ["null", array(map(["Inner", "null"]))]),
            field("def", inner),
        ]));
        expect(rows[0].children?.map(row => row.name)).toEqual(["v"]);
    });

    it("has none for a union of several types", () => {
        const rows = rowsFor(record("Top", [field("a", ["null", inner, "string"])]));
        expect(rows[0].children).toBeUndefined();
    });

    it("resolves names inside a nested record against that record's namespace", () => {
        const rows = rowsFor(record("Top", [
            field("a", record("Inner", [field("h", fixed("Hash")), field("again", "Hash")], { namespace: "com.inner" })),
        ], { namespace: "com.example" }));

        expect(links(rows[0].children?.[1].type as TypeDescription)).toEqual(["/com.inner.Hash?source=com.example.Top"]);
    });

    it("offers enum symbols for a field that names an enum directly", () => {
        const rows = rowsFor(record("Top", [
            field("a", { type: "enum", name: "E", symbols: ["X", "Y"], default: "Y" }),
            field("b", "E"),
        ]));

        expect(rows[1].enumRows?.map(row => row.option)).toEqual([
            { title: "X", default: false },
            { title: "Y", default: true },
        ]);
        expect(rows[0].enumRows).toEqual(rows[1].enumRows);
    });

    it("returns no enum rows without symbols", () => {
        const definition = toNamedDefinition({ type: "enum", name: "E" }, "");
        expect(definition && buildEnumRows(definition)).toEqual([]);
    });
});

describe("describeType", () => {
    it("lists every branch of a union", () => {
        const type = describeIn(["null", "int", "string", "boolean"]);
        expect(type.branches?.map(label)).toEqual(["NULL", "INT", "STRING", "BOOLEAN"]);
    });

    it("has exactly one branch for a one-branch union", () => {
        expect(describeIn(["string"]).branches?.map(label)).toEqual(["STRING"]);
    });

    it("recognises a primitive written as an object", () => {
        const type = describeIn({ type: "string", "avro.java.string": "String" });
        expect(label(type)).toBe("STRING");
        expect(type.kind).toBe("primitive");
        expect(type.tooltip).toBe("unicode character sequence");
    });

    it("shows nested arrays and maps in full", () => {
        expect(label(describeIn(array(array("string"))))).toBe("ARRAY<ARRAY<STRING>>");
        expect(label(describeIn(array(map("long"))))).toBe("ARRAY<MAP<LONG>>");
        expect(label(describeIn(map(map(array("int")))))).toBe("MAP<MAP<ARRAY<INT>>>");
    });

    it("shows a union inside brackets", () => {
        expect(label(describeIn(array(["null", "string"])))).toBe("ARRAY<NULL | STRING>");
        expect(label(describeIn(map(["null", array("int"), "string"])))).toBe("MAP<NULL | ARRAY<INT> | STRING>");
    });

    it("labels logical types and keeps the base type in the tooltip", () => {
        const type = describeIn({ type: "long", logicalType: "timestamp-millis" });
        expect(label(type)).toBe("timestamp-millis");
        expect(type.tooltip).toBe("Logical type on LONG: 64-bit signed integer");
    });

    it("shows the precision and scale of a decimal", () => {
        expect(label(describeIn({ type: "bytes", logicalType: "decimal", precision: 10, scale: 2 }))).toBe("decimal(10, 2)");
        expect(label(describeIn(array({ type: "bytes", logicalType: "decimal", precision: 5 })))).toBe("ARRAY<decimal(5, 0)>");
    });

    it("links a logical type on a fixed to the fixed", () => {
        const type = describeIn(fixed("Ratio", { logicalType: "decimal", precision: 9, scale: 2 }));
        expect(label(type)).toBe("decimal(9, 2)");
        expect(type.tooltip).toContain("FIXED Ratio");
        expect(links(type)).toEqual(["/com.example.Ratio?source=com.example.Top"]);
    });

    it("links a type defined in the file with the source parameter", () => {
        const hash = fixed("Hash");
        expect(links(describeIn(hash))).toEqual(["/com.example.Hash?source=com.example.Top"]);
        expect(links(describeIn("Hash", [hash]))).toEqual(["/com.example.Hash?source=com.example.Top"]);
    });

    it("links a type of another namespace defined in the file, also inside brackets", () => {
        const type = describeIn(array(["null", "com.other.Address"]), [fixed("com.other.Address")]);
        expect(label(type)).toBe("ARRAY<NULL | Address>");
        expect(links(type)).toEqual(["/com.other.Address?source=com.example.Top"]);
    });

    it("shows a name the file does not define as plain text", () => {
        expect(describeIn("com.other.Missing")).toEqual({ kind: "reference", parts: [{ text: "com.other.Missing" }], tooltip: "" });
        expect(describeIn("Missing").parts).toEqual([{ text: "Missing" }]);
        expect(links(describeIn(array(["null", "com.other.Missing"])))).toEqual([]);
    });

    it("says so when a type is malformed", () => {
        expect(label(describeIn(5))).toBe("TYPE IS UNKNOWN");
        expect(label(describeIn([]))).toBe("TYPE IS UNKNOWN");
    });

    it("does not modify the schema", () => {
        const schema = deepFreeze(record("A", [
            field("b", ["null", record("B", [field("back", array("A")), field("self", map("B"))])]),
            field("again", "B"),
        ], { namespace: "com.example" }));
        const before = JSON.stringify(schema);

        rowsFor(schema);

        expect(JSON.stringify(schema)).toBe(before);
    });
});

describe("schema index", () => {
    const file = (path: string, schema: unknown) => ({ path, content: JSON.stringify(schema) });

    it("records the path, so the folder need not match the namespace", () => {
        const { entries } = buildIndex([file("wrong/place/x.avsc", record("Thing", [], { namespace: "com.example" }))]);
        expect(entries).toEqual([{
            fullName: "com.example.Thing",
            namespace: "com.example",
            name: "Thing",
            type: "record",
            path: "wrong/place/x.avsc",
        }]);
    });

    it("handles dotted names and types without a namespace", () => {
        const { entries } = buildIndex([
            file("a.avsc", record("com.dotted.Full", [])),
            file("b.avsc", record("Bare", [])),
        ]);
        expect(entries.map(e => [e.fullName, e.namespace, e.name])).toEqual([
            ["Bare", "", "Bare"],
            ["com.dotted.Full", "com.dotted", "Full"],
        ]);
        expect(groupByNamespace(createSchemaIndex(entries)).map(group => group.label)).toEqual(["(no namespace)", "com.dotted"]);
    });

    it("skips bad files with a warning naming each", () => {
        const { entries, warnings } = buildIndex([
            { path: "broken.avsc", content: "{ nope" },
            file("union.avsc", ["null", "string"]),
            file("primitive.avsc", "string"),
            { path: "bom.avsc", content: `\uFEFF${JSON.stringify(fixed("Ok"))}` },
        ]);
        expect(entries.map(e => e.fullName)).toEqual(["Ok"]);
        expect(warnings.map(w => w.split(":")[0])).toEqual(["Skipping broken.avsc", "Skipping primitive.avsc", "Skipping union.avsc"]);
    });

    it("warns about a file that uses a type it does not define, and still lists it", () => {
        const { entries, warnings } = buildIndex([
            file("a.avsc", record("com.x.A", [field("b", "com.x.B"), field("c", "C")])),
            file("b.avsc", fixed("com.x.B")),
        ]);

        expect(entries.map(e => e.fullName)).toEqual(["com.x.A", "com.x.B"]);
        expect(warnings).toEqual(["a.avsc is not self-contained: it uses but does not define com.x.B, com.x.C"]);
    });

    it("keeps the first of two duplicates, whatever order the files arrive in", () => {
        const first = file("a.avsc", fixed("com.x.Same"));
        const second = file("b.avsc", fixed("com.x.Same"));

        for (const files of [[first, second], [second, first]]) {
            const { entries, warnings } = buildIndex(files);
            expect(entries.map(e => e.path)).toEqual(["a.avsc"]);
            expect(warnings).toEqual(["Skipping b.avsc: com.x.Same is already defined in a.avsc"]);
        }
    });

    it("sorts by namespace and name", () => {
        const { entries } = buildIndex(["b.B", "b.A", "a.Z"].map((name, i) => file(`${i}.avsc`, fixed(name))));
        expect(entries.map(e => e.fullName)).toEqual(["a.Z", "b.A", "b.B"]);
    });

    it("escapes each part of the file path in the URL", () => {
        expect(schemaUrl(".", "my dir/a#b.avsc")).toBe("./avro/my%20dir/a%23b.avsc");
    });

    it("does not double the slash after the base URL", () => {
        expect(schemaUrl("./", "a.avsc")).toBe("./avro/a.avsc");
        expect(schemaUrl("/", "a.avsc")).toBe("/avro/a.avsc");
    });
});

describe("readSchemaIndex", () => {
    const entry = { fullName: "com.example.sky.Planet", namespace: "com.example.sky", name: "Planet", type: "record", path: "Planet.avsc" };

    it("gives the entries of an index, including an empty one and one with keys it does not know", () => {
        expect(readSchemaIndex({ schemas: [entry] })).toEqual({ entries: [entry], site: {} });
        expect(readSchemaIndex({ schemas: [] })).toEqual({ entries: [], site: {} });
        expect(readSchemaIndex({ schemas: [entry], generated: "today" })?.entries).toEqual([entry]);
    });

    it("gives the site information", () => {
        const site = { title: "Sky Survey", repoUrl: "https://example.com/sky", release: "1.4.2" };

        expect(readSchemaIndex({ ...site, schemas: [] })?.site).toEqual(site);
    });

    it.each([
        ["values that are not strings", { title: 4, repoUrl: ["https://example.com"], release: null }],
        ["empty values", { title: "  ", repoUrl: "", release: "\n" }],
        ["values that are too long", { title: "a".repeat(81), release: "1".repeat(41) }],
        ["values with line breaks", { title: "Sky\nSurvey", release: "1\u00002" }],
        ["a script as the address", { repoUrl: "javascript:alert(1)" }],
        ["a data address", { repoUrl: "data:text/html,sky" }],
        ["an address without a scheme", { repoUrl: "example.com/sky" }],
        ["an address with a password", { repoUrl: "https://ada:token@example.com/sky" }],
    ])("leaves out %s, and still reads the schemas", (_case, site) => {
        expect(readSchemaIndex({ ...site, schemas: [entry] })).toEqual({ entries: [entry], site: {} });
    });

    it.each([
        ["null", null],
        ["a string", "schemas"],
        ["a bare array", [entry]],
        ["no schemas", {}],
        ["schemas that are not an array", { schemas: {} }],
        ["an entry that is not an object", { schemas: [entry, "Planet"] }],
        ["a missing field", { schemas: [{ ...entry, path: undefined }] }],
        ["a field that is not a string", { schemas: [{ ...entry, namespace: 1 }] }],
        ["a type that is not a named kind", { schemas: [{ ...entry, type: "array" }] }],
    ])("rejects %s", (_case, value) => {
        expect(readSchemaIndex(value)).toBeUndefined();
    });
});

describe("checkLabel", () => {
    it("trims, and takes an empty value as none", () => {
        expect(checkLabel("  Sky Survey \n", 80)).toEqual({ value: "Sky Survey" });
        expect(checkLabel(" \t ", 80)).toEqual({});
        expect(checkLabel("", 80)).toEqual({});
    });

    it("counts characters after trimming", () => {
        expect(checkLabel(` ${"a".repeat(80)} `, 80).value).toHaveLength(80);
        expect(checkLabel("a".repeat(81), 80)).toEqual({ problem: "can be at most 80 characters" });
        // Each of these is two UTF-16 units.
        expect(checkLabel("\u{1FA90}".repeat(40), 40).problem).toBeUndefined();
    });

    it.each(["a\nb", "a\r\nb", "a\tb", "a\u0000b", "a\u001bb", "a\u007fb", "a\u0085b", "a\u2028b"])("rejects %j", value => {
        expect(checkLabel(value, 80).problem).toBe("cannot contain control characters, such as line breaks");
    });

    it("accepts markup, which is only ever shown as text", () => {
        expect(checkLabel("<b>Sky & \"Stars\"</b>", 80)).toEqual({ value: "<b>Sky & \"Stars\"</b>" });
    });
});

describe("checkRepoUrl", () => {
    it.each([
        ["https://example.com/sky/schemas", "https://example.com/sky/schemas"],
        ["http://git.example.com:8080/sky", "http://git.example.com:8080/sky"],
        ["  HTTPS://Example.COM  ", "https://example.com/"],
        ["https://example.com/sky charts", "https://example.com/sky%20charts"],
    ])("accepts %j", (url, href) => {
        expect(checkRepoUrl(url)).toEqual({ value: href });
    });

    it("takes an empty value as none", () => {
        expect(checkRepoUrl("  ")).toEqual({});
    });

    it.each([
        "javascript:alert(1)",
        " JavaScript:alert(1)",
        "data:text/html,<script>alert(1)</script>",
        "file:///etc/hosts",
        "ftp://example.com/sky",
        "mailto:sky@example.com",
        "git@example.com:sky/schemas.git",
        "ssh://git@example.com/sky.git",
        "../schemas",
        "/schemas",
        "//example.com/sky",
        "example.com/sky/schemas",
        "not a url",
    ])("rejects %j", url => {
        expect(checkRepoUrl(url)).toEqual({ problem: "must be an absolute http: or https: URL" });
    });

    it.each([
        "https://token@example.com/sky.git",
        "https://ada:secret@example.com/sky.git",
        "http://:secret@example.com",
    ])("rejects %j, which would put a secret on the page", url => {
        const { value, problem } = checkRepoUrl(url);

        expect(value).toBeUndefined();
        expect(problem).toBe("must not contain a user name or password, because it is shown on the site");
    });
});
