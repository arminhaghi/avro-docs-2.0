import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation, useNavigate, type NavigateFunction } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import styles from "./App.css?raw";
import Item from "./Item";
import ErrorBoundary from "./components/ErrorBoundary";
import { measure } from "./components/measure";
import { SchemaIndexContext } from "./context/data";
import { createSchemaIndex, IndexEntry } from "./schema/schemaIndex";
import { readFavorites, readRecents, recordVisit } from "./storage/savedPages";

const entry = (name: string): IndexEntry => (
    { fullName: `com.example.${name}`, namespace: "com.example", name, type: "record", path: `files/${name}.avsc` }
);

const schema = (name: string, fieldName: string) => ({
    type: "record",
    name,
    namespace: "com.example",
    fields: [{ name: fieldName, type: { type: "fixed", name: `${name}Hash`, size: 8 } }],
});

interface Reply {
    ok: boolean;
    json: () => Promise<unknown>;
}

const found = (body: unknown): Reply => ({ ok: true, json: () => Promise.resolve(body) });
const missing: Reply = { ok: false, json: () => Promise.reject(new Error("no body")) };

/** A fetch stand-in whose requests are answered by the test, in any order. */
let requests: { url: string; reply: (reply: Reply) => Promise<void> }[] = [];
const realFetch = window.fetch;
const realConsoleError = console.error;

/** The route the page is at, and a way to move through history. */
let url = "";
let router!: NavigateFunction;

beforeEach(() => {
    localStorage.clear();
    requests = [];
    window.fetch = ((url: string) => new Promise<Reply>(resolve => {
        requests.push({
            url,
            reply: async (reply) => {
                await act(async () => {
                    resolve(reply);
                });
            },
        });
    })) as unknown as typeof window.fetch;
});

afterEach(() => {
    window.fetch = realFetch;
    console.error = realConsoleError;
});

const open = (path: string) => {
    const Page = () => {
        router = useNavigate();
        const { pathname, search } = useLocation();
        url = pathname + search;
        return <Item />;
    };
    render(
        <SchemaIndexContext value={createSchemaIndex(["A", "B", "C"].map(entry))}>
            <MemoryRouter initialEntries={[path]}>
                <Routes>
                    <Route path="/:item" element={<Page />} />
                </Routes>
            </MemoryRouter>
        </SchemaIndexContext>,
    );
    return (to: string) => act(async () => {
        await router(to);
    });
};

describe("Item", () => {
    it("loads the file named by the index", async () => {
        open("/com.example.A");
        expect(requests[0].url).toContain("/avro/files/A.avsc");

        await requests[0].reply(found(schema("A", "fieldOfA")));

        expect(screen.getByText("fieldOfA")).toBeInTheDocument();
    });

    it("shows a loading indicator until the file arrives", async () => {
        open("/com.example.A");
        expect(screen.getByRole("status", { name: "Loading schema" })).toBeInTheDocument();

        await requests[0].reply(found(schema("A", "fieldOfA")));

        expect(screen.queryByRole("status", { name: "Loading schema" })).not.toBeInTheDocument();
    });

    it("drops the previous schema when navigating to a type that does not exist", async () => {
        const go = open("/com.example.A");
        await requests[0].reply(found(schema("A", "fieldOfA")));

        await go("/com.example.Nope");

        expect(screen.queryByText("fieldOfA")).not.toBeInTheDocument();
        expect(screen.getByText("Schema not found")).toBeInTheDocument();
    });

    it("does not link a name the file does not define, even if another file has that type", async () => {
        open("/com.example.A");
        await requests[0].reply(found({ ...schema("A", "fieldOfA"), fields: [{ name: "other", type: "com.example.B" }] }));

        expect(screen.getByText("com.example.B")).toBeInTheDocument();
        expect(screen.queryByRole("link")).not.toBeInTheDocument();
    });

    it("treats a non-OK response as not found", async () => {
        const go = open("/com.example.A");
        await requests[0].reply(found(schema("A", "fieldOfA")));

        await go("/com.example.B");
        expect(screen.queryByText("fieldOfA")).not.toBeInTheDocument();
        await requests[1].reply(missing);

        expect(screen.getByText("Schema not found")).toBeInTheDocument();
    });

    it("reports content that cannot be parsed", async () => {
        console.error = () => undefined;
        open("/com.example.A");

        await requests[0].reply({ ok: true, json: () => Promise.reject(new SyntaxError("bad")) });

        expect(screen.getByText("Schema could not be loaded")).toBeInTheDocument();
    });

    it("ignores a response that arrives after a newer one", async () => {
        const go = open("/com.example.A");
        await go("/com.example.B");

        await requests[1].reply(found(schema("B", "fieldOfB")));
        await requests[0].reply(found(schema("A", "fieldOfA")));

        expect(screen.getByText("fieldOfB")).toBeInTheDocument();
        expect(screen.queryByText("fieldOfA")).not.toBeInTheDocument();
    });

    it("reloads when only the source parameter changes", async () => {
        const go = open("/com.example.AHash?source=com.example.A");
        await requests[0].reply(found(schema("A", "fieldOfA")));
        expect(screen.getByText("Size 8")).toBeInTheDocument();

        await go("/com.example.AHash?source=com.example.B");
        await requests[1].reply(found(schema("B", "fieldOfB")));

        expect(screen.queryByText("Size 8")).not.toBeInTheDocument();
        expect(screen.getByText("com.example.AHash is not defined in files/B.avsc.")).toBeInTheDocument();
    });

    it("says when the source file is not in the index", () => {
        open("/com.example.AHash?source=com.example.Nope");

        expect(screen.getByText("Schema not found")).toBeInTheDocument();
        expect(requests).toEqual([]);
    });
});

describe("Record table", () => {
    const record = {
        type: "record",
        name: "A",
        namespace: "com.example",
        doc: "See [the guide](https://example.com/guide).",
        fields: [
            { name: "colour", type: { type: "enum", name: "Colour", symbols: ["RED", "GREEN"] } },
            { name: "child", type: { type: "record", name: "Child", fields: [{ name: "inner", type: "int" }] } },
        ],
    };
    const expand = (fieldName: string) =>
        fireEvent.click(screen.getByText(fieldName).closest("tr")!.querySelector("button.ant-table-row-expand-icon")!);

    it("expands a record field to its fields and an enum field to its symbols", async () => {
        const warnings: unknown[] = [];
        console.error = (...args: unknown[]) => warnings.push(args);
        open("/com.example.A");
        await requests[0].reply(found(record));
        expect(screen.queryByText("inner")).not.toBeInTheDocument();
        expect(screen.queryByText("RED")).not.toBeInTheDocument();

        expand("child");
        expand("colour");

        expect(screen.getByText("inner").closest("tr")).toHaveClass("ant-table-row-level-1");
        expect(screen.getByText("RED")).toBeInTheDocument();
        expect(document.querySelector(".ant-table-expanded-row")).toBeNull();
        expect(warnings).toEqual([]);
    });

    it("heads the symbols of an expanded enum and marks the default one", async () => {
        open("/com.example.A");
        const colour = { type: "enum", name: "Colour", symbols: ["RED", "GREEN"], default: "GREEN" };
        await requests[0].reply(found({ ...record, fields: [{ name: "colour", type: colour }] }));
        expect(screen.getByRole("columnheader", { name: "Data type" })).toBeInTheDocument();

        expand("colour");

        expect(screen.getByRole("columnheader", { name: "Symbols" })).toBeInTheDocument();
        expect(screen.getByText("default").closest("td")).toHaveTextContent("GREEN");
    });

    it("heads the symbols of an enum's own page and marks the default one", async () => {
        open("/com.example.A");
        await requests[0].reply(found({ type: "enum", name: "A", symbols: ["RED", "GREEN"], default: "RED" }));

        expect(screen.getByRole("columnheader", { name: "Symbols" })).toBeInTheDocument();
        expect(screen.getByText("default").closest("td")).toHaveTextContent("RED");
    });

    // White text on a lighter grey than this falls short of 4.5:1.
    it("shows a logical type as a tag in a grey dark enough to read", async () => {
        open("/com.example.A");
        await requests[0].reply(found({ ...record, fields: [{ name: "id", type: { type: "string", logicalType: "uuid" } }] }));

        expect(screen.getByText("uuid")).toHaveStyle({ backgroundColor: "#767676" });
    });

    it("opens links in documentation in a new tab", async () => {
        open("/com.example.A");
        await requests[0].reply(found(record));

        const link = screen.getByRole("link", { name: "the guide" });
        expect(link).toHaveAttribute("href", "https://example.com/guide");
        expect(link).toHaveAttribute("target", "_blank");
        expect(link).toHaveAttribute("rel", "noopener noreferrer");
        // What the stylesheet colours and underlines.
        expect(link).toHaveClass("doc-link");
    });

    // A code element may only hold inline content, and code written in the text has to stand out.
    it("renders the documentation of a type as blocks, with only its code spans as code", async () => {
        open("/com.example.A");
        await requests[0].reply(found({ ...record, doc: "Uses `colour`.\n\n- one item" }));

        const item = screen.getByText("one item");
        expect(item.closest("code")).toBeNull();
        expect(item.closest(".type-doc")).not.toBeNull();
        expect(screen.getByText("colour", { selector: "code" }).parentElement?.closest("code")).toBeNull();
    });
});

describe("Record table layout", () => {
    const show = async (fields: unknown[], extra: object = {}) => {
        open("/com.example.A");
        await requests[0].reply(found({ type: "record", name: "A", namespace: "com.example", fields, ...extra }));
    };
    const headers = () => screen.getAllByRole("columnheader").map(header => header.textContent);
    const expand = (fieldName: string) => fireEvent.click(
        document.querySelector(`[data-row-key^="${fieldName}-"] button.ant-table-row-expand-icon`)!,
    );
    const columnWidths = () => Array.from(document.querySelectorAll("col"), col => col.style.width);
    const cell = (row: string, column: number) => document.querySelector(`[data-row-key="${row}"]`)!.children[column] as HTMLElement;

    const child = (fields: unknown[]) => ({ name: "child", type: { type: "record", name: "Child", fields } });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("has a column for defaults when a field has one", async () => {
        await show([{ name: "count", type: "int", default: 0 }]);

        expect(headers()).toEqual(["Name", "Data type", "Default", "Documentation"]);
        // Documentation has no width of its own: it takes the rest.
        expect(columnWidths()).toEqual([
            "var(--record-name-width, 20%)", "var(--record-type-width, 19%)", "var(--record-default-width, 24%)",
        ]);
    });

    // jsdom applies no container query, so this reads the rule. A cap other than what the share comes to
    // where the cap starts would make the column jump there.
    it("caps each shared column at what its share comes to where the caps start", async () => {
        await show([{ name: "count", type: "int", default: 0 }]);
        // The wrapper the query measures is 1px wider than the table, by the table's border.
        const tableWidth = Number(/@container record-table \(min-width: (\d+)px\)/.exec(styles)![1]) - 1;

        expect(columnWidths()).toHaveLength(3);
        for (const width of columnWidths()) {
            const [, variable, share] = /^var\((--[a-z-]+), (\d+)%\)$/.exec(width)!;
            expect(styles).toContain(`${variable}: ${tableWidth * Number(share) / 100}px;`);
        }
    });

    it("has that column when only a nested field has a default", async () => {
        await show([child([{ name: "inner", type: "string", default: "" }])]);

        expect(headers()).toContain("Default");
    });

    it("leaves the column out when no field at any depth has a default", async () => {
        const colour = { name: "colour", type: { type: "enum", name: "Colour", symbols: ["RED"], default: "RED" } };
        await show([child([{ name: "inner", type: "int" }]), colour]);

        expect(headers()).toEqual(["Name", "Data type", "Documentation"]);
        expect(columnWidths()).toEqual(["var(--record-name-width, 20%)", "var(--record-type-width, 19%)"]);

        expand("colour");

        expect(screen.getByText("RED").closest(".symbols-cell")).toHaveAttribute("colspan", "3");
    });

    it("spans an enum's symbols over the column for defaults too", async () => {
        const colour = { name: "colour", type: { type: "enum", name: "Colour", symbols: ["RED"] }, default: "RED" };
        await show([colour]);

        expand("colour");

        expect(screen.getByText("RED").closest(".symbols-cell")).toHaveAttribute("colspan", "4");
    });

    it("lets a long name break between its words without changing its text", async () => {
        const name = "colourGradingReference_source";
        await show([{ name, type: { type: "record", name: "SurvivingPrint", fields: [] } }]);

        const field = cell(`${name}-0`, 0).querySelector(".field-name")!;
        expect(field.textContent).toBe(name);
        expect(field.querySelectorAll("wbr")).toHaveLength(3);
        const link = screen.getByRole("link", { name: "SurvivingPrint" });
        expect(link.textContent).toBe("SurvivingPrint");
        expect(link.querySelectorAll("wbr")).toHaveLength(1);
    });

    it("keeps each OR with the branch after it", async () => {
        await show([{ name: "value", type: ["null", "string", "int"] }]);

        const branches = Array.from(cell("value-0", 1).querySelectorAll(".union-branch"), branch => branch.textContent);
        expect(branches).toEqual(["NULL", "ORSTRING", "ORINT"]);
        expect(cell("value-0", 1)).toHaveTextContent("NULLORSTRINGORINT");
    });

    it.each([
        ["an object", { mark: "none", faded: true }, "{\n  \"mark\": \"none\",\n  \"faded\": true\n}"],
        ["an array", ["REPAIR", "SCAN"], "[\n  \"REPAIR\",\n  \"SCAN\"\n]"],
        ["a string", "not yet", "\"not yet\""],
    ])("lays out %s default once it is expanded", async (_what, value, laidOut) => {
        vi.spyOn(measure, "isCutOff").mockReturnValue(true);
        await show([{ name: "value", type: "string", default: value }]);
        const shown = () => cell("value-0", 2).querySelector(".collapsible-content")!.textContent;
        expect(shown()).toBe(JSON.stringify(value));

        fireEvent.click(screen.getByRole("button", { name: "Show more" }));

        expect(shown()).toBe(laidOut);
    });

    it("has no control on text that fits, and nothing at all for a missing default or doc", async () => {
        await show([{ name: "a", type: "int", default: 1, doc: "Short." }, { name: "b", type: "int" }]);

        expect(screen.queryByRole("button", { name: "Show more" })).not.toBeInTheDocument();
        expect(cell("b-1", 2)).toBeEmptyDOMElement();
        expect(cell("b-1", 3)).toBeEmptyDOMElement();
    });

    it("cuts a long description of the type, and leaves one out that is not there", async () => {
        vi.spyOn(measure, "isCutOff").mockReturnValue(true);
        await show([], { doc: "A long story." });

        const toggle = screen.getByRole("button", { name: "Show more" });
        expect(toggle.closest(".type-doc")).toHaveTextContent("A long story.");
    });

    it("renders headings in documentation below the page's own", async () => {
        await show([], { doc: "# One\n## Two\n### Three\n#### Four\n##### Five\n###### Six" });

        const levels = ["One", "Two", "Three", "Four", "Five", "Six"]
            .map(name => screen.getByRole("heading", { name }).tagName);
        expect(levels).toEqual(["H3", "H4", "H5", "H6", "H6", "H6"]);
        expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("A");
    });

    it("summarizes a type's documentation in plain text for its tag", async () => {
        const hash = { type: "fixed", name: "Hash", size: 8, doc: "A **digest** of `one` [reel](https://example.com).\n\nMore." };
        await show([{ name: "hash", type: hash }]);
        vi.useFakeTimers();

        fireEvent.mouseEnter(screen.getByRole("link", { name: "Hash" }).closest(".ant-tag")!);
        await act(async () => {
            vi.advanceTimersByTime(1000);
        });
        vi.useRealTimers();

        expect(await screen.findByRole("tooltip")).toHaveTextContent(/^A digest of one reel\.$/);
    });
});

const pageSchema = {
    type: "record",
    name: "A",
    namespace: "com.example",
    doc: "About A.",
    fields: [
        { name: "hash", type: { type: "fixed", name: "Hash", size: 8 } },
        { name: "child", type: { type: "record", name: "Child", fields: [{ name: "digest", type: "Hash" }] } },
        { name: "colour", type: { type: "enum", name: "Colour", symbols: ["RED"] } },
    ],
};

/** The child above as a schema of its own. */
const childSchema = {
    type: "record",
    name: "Child",
    namespace: "com.example",
    fields: [{ name: "digest", type: { type: "fixed", name: "Hash", size: 8 } }],
};

const load = async (path: string) => {
    const go = open(path);
    await requests[0].reply(found(pageSchema));
    return go;
};

const shownJson = () => document.querySelector("pre code")?.textContent;
const pretty = (value: unknown) => JSON.stringify(value, null, 2);
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const choose = (view: "Docs" | "JSON") => fireEvent.click(screen.getByRole("radio", { name: view }));

describe("JSON view", () => {
    it("replaces the body with the file, keeping the heading, and is part of the URL", async () => {
        await load("/com.example.A");
        expect(screen.getByRole("radio", { name: "Docs" })).toBeChecked();

        choose("JSON");

        expect(url).toBe("/com.example.A?view=json");
        expect(shownJson()).toBe(pretty(pageSchema));
        expect(screen.queryByRole("table")).not.toBeInTheDocument();
        expect(screen.getByRole("heading", { name: "A" })).toBeInTheDocument();
        expect(screen.getByText("com.example.A", { selector: "strong" })).toBeInTheDocument();
        expect(screen.getByText("About A.", { selector: "p" })).toBeInTheDocument();
        expect(requests).toHaveLength(1);
    });

    it("comes from the URL, and Back returns to the documentation", async () => {
        await load("/com.example.A");
        choose("JSON");

        await act(async () => {
            await router(-1);
        });

        expect(url).toBe("/com.example.A");
        expect(screen.getByRole("table")).toBeInTheDocument();
        expect(shownJson()).toBeUndefined();
    });

    it("keeps the source of a nested type, whose JSON is a schema of its own", async () => {
        await load("/com.example.Child?source=com.example.A&view=json");

        expect(shownJson()).toBe(pretty(childSchema));

        choose("Docs");
        expect(url).toBe("/com.example.Child?source=com.example.A");
        expect(screen.getByRole("link", { name: "Hash" })).toHaveAttribute("href", "/com.example.Hash?source=com.example.A");
    });

    it.each([
        ["com.example.Colour", { type: "enum", name: "Colour", namespace: "com.example", symbols: ["RED"] }],
        ["com.example.Hash", { type: "fixed", name: "Hash", namespace: "com.example", size: 8 }],
    ])("is offered for %s too", async (fullName, expected) => {
        await load(`/${fullName}?source=com.example.A`);

        choose("JSON");

        expect(shownJson()).toBe(pretty(expected));
    });
});

describe("Copy schema", () => {
    const writeText = vi.fn<(text: string) => Promise<void>>();

    beforeEach(() => {
        writeText.mockReset().mockResolvedValue();
        Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    });

    afterEach(() => {
        vi.useRealTimers();
        Reflect.deleteProperty(navigator, "clipboard");
    });

    it("copies what the JSON view shows, from either view", async () => {
        await load("/com.example.Child?source=com.example.A");

        await act(async () => click("Copy schema"));
        choose("JSON");

        expect(writeText).toHaveBeenCalledWith(pretty(childSchema));
        expect(writeText).toHaveBeenCalledWith(shownJson());
    });

    it("says for two seconds that it has copied, also to screen readers", async () => {
        await load("/com.example.A");
        vi.useFakeTimers();

        await act(async () => click("Copy schema"));

        expect(screen.getByRole("button", { name: "Copied" })).toBeInTheDocument();
        expect(screen.getByRole("status")).toHaveTextContent("Schema copied to the clipboard");

        act(() => {
            vi.advanceTimersByTime(2000);
        });

        expect(screen.getByRole("button", { name: "Copy schema" })).toBeInTheDocument();
        expect(screen.getByRole("status")).toBeEmptyDOMElement();
    });

    it.each([
        ["refuses", () => writeText.mockRejectedValue(new Error("denied"))],
        ["is missing", () => Reflect.deleteProperty(navigator, "clipboard")],
    ])("says so when the clipboard %s", async (_what, breakClipboard) => {
        console.error = () => undefined;
        await load("/com.example.A");
        breakClipboard();

        await act(async () => click("Copy schema"));

        expect(await screen.findByText("The schema could not be copied.")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Copied" })).not.toBeInTheDocument();
    });
});

describe("Favorite star", () => {
    it("adds and removes the type, and shows which it will do", async () => {
        await load("/com.example.A");
        const star = screen.getByRole("button", { name: "Add A to favorites" });
        expect(star).toHaveAttribute("aria-pressed", "false");

        fireEvent.click(star);

        expect(star).toHaveAccessibleName("Remove A from favorites");
        expect(star).toHaveAttribute("aria-pressed", "true");
        expect(readFavorites()).toEqual([{ fullName: "com.example.A", kind: "record" }]);

        fireEvent.click(star);

        expect(star).toHaveAttribute("aria-pressed", "false");
        expect(readFavorites()).toEqual([]);
    });

    it("works for a nested type, which is stored with its source", async () => {
        await load("/com.example.Colour?source=com.example.A&view=json");

        click("Add Colour to favorites");

        expect(readFavorites()).toEqual([{ fullName: "com.example.Colour", source: "com.example.A", kind: "enum" }]);
    });
});

describe("a type with its own file that another file defines too", () => {
    const hash = { type: "fixed", name: "Hash", size: 8 };
    const b = { type: "record", name: "B", namespace: "com.example", fields: [{ name: "hash", type: hash }] };
    const a = { type: "record", name: "A", namespace: "com.example", fields: [{ name: "b", type: b }] };
    const nested = "/com.example.B?source=com.example.A";
    const own = "/com.example.B";

    it("is viewed once, whichever way it was reached", async () => {
        const go = open(nested);
        await requests[0].reply(found(a));
        expect(readRecents()).toEqual([{ fullName: "com.example.B", source: "com.example.A", kind: "record" }]);

        await go(own);
        await requests[1].reply(found(b));

        expect(readRecents()).toEqual([{ fullName: "com.example.B", kind: "record" }]);
    });

    it.each([[nested, a, own, b], [own, b, nested, a]])(
        "shows the star pressed on the other route after starring it at %s",
        async (from, fromFile, to, toFile) => {
            const go = open(from);
            await requests[0].reply(found(fromFile));
            click("Add B to favorites");
            const starred = readFavorites();

            await go(to);
            await requests[1].reply(found(toFile));

            expect(screen.getByRole("button", { name: "Remove B from favorites" })).toHaveAttribute("aria-pressed", "true");
            expect(readFavorites()).toEqual(starred);

            click("Remove B from favorites");
            expect(readFavorites()).toEqual([]);
        },
    );
});

describe("visits", () => {
    const visited = () => readRecents().map(saved => saved.fullName);

    it("are recorded once the page shows a type, with the source of a nested one and without the view", async () => {
        const go = open("/com.example.Hash?source=com.example.A&view=json");
        expect(visited()).toEqual([]);

        await requests[0].reply(found(pageSchema));

        expect(readRecents()).toEqual([{ fullName: "com.example.Hash", source: "com.example.A", kind: "fixed" }]);

        await go("/com.example.A");
        await requests[1].reply(found(pageSchema));

        expect(visited()).toEqual(["com.example.A", "com.example.Hash"]);
    });

    it.each([
        ["a file that does not load", "/com.example.A", missing],
        ["a file that is not a schema", "/com.example.A", found(["not a schema"])],
        ["a type the file does not define", "/com.example.Nope?source=com.example.A", found(pageSchema)],
    ])("are not recorded for %s", async (_what, path, reply) => {
        open(path);

        await requests[0].reply(reply);

        expect(screen.getByRole("alert")).toBeInTheDocument();
        expect(visited()).toEqual([]);
    });

    it("are not recorded again when only the view changes", async () => {
        await load("/com.example.A");
        act(() => recordVisit({ fullName: "com.example.B", kind: "record" }));

        choose("JSON");
        choose("Docs");

        expect(visited()).toEqual(["com.example.B", "com.example.A"]);
    });
});

describe("ErrorBoundary", () => {
    it("shows a message instead of a blank page", () => {
        console.error = () => undefined;
        const Broken = (): never => {
            throw new Error("boom");
        };

        render(<MemoryRouter><ErrorBoundary><Broken /></ErrorBoundary></MemoryRouter>);

        expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
        expect(screen.getByRole("link", { name: "Back to home" })).toHaveAttribute("href", "/");
    });
});
