import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useNavigate, type NavigateFunction } from "react-router";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Item from "./Item";
import ErrorBoundary from "./components/ErrorBoundary";
import { SchemaIndexContext } from "./context/data";
import { createSchemaIndex, IndexEntry } from "./schema/schemaIndex";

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

beforeEach(() => {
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
    let navigate!: NavigateFunction;
    const Page = () => {
        navigate = useNavigate();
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
        await navigate(to);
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
        expect(screen.getByText("Schema not found!")).toBeInTheDocument();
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

        expect(screen.getByText("Schema not found!")).toBeInTheDocument();
    });

    it("reports content that cannot be parsed", async () => {
        console.error = () => undefined;
        open("/com.example.A");

        await requests[0].reply({ ok: true, json: () => Promise.reject(new SyntaxError("bad")) });

        expect(screen.getByText("Schema could not be loaded!")).toBeInTheDocument();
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

        expect(screen.getByText("Schema not found!")).toBeInTheDocument();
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

    it("opens links in documentation in a new tab", async () => {
        open("/com.example.A");
        await requests[0].reply(found(record));

        const link = screen.getByRole("link", { name: "the guide" });
        expect(link).toHaveAttribute("href", "https://example.com/guide");
        expect(link).toHaveAttribute("target", "_blank");
        expect(link).toHaveAttribute("rel", "noopener noreferrer");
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

describe("ErrorBoundary", () => {
    it("shows a message instead of a blank page", () => {
        console.error = () => undefined;
        const Broken = (): never => {
            throw new Error("boom");
        };

        render(<ErrorBoundary><Broken /></ErrorBoundary>);

        expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
    });
});
