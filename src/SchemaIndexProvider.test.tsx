import { act, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Home from "./Home";
import { SchemaIndexProvider, useSchemaIndex } from "./context/data";

interface Reply {
    ok: boolean;
    status: number;
    json: () => Promise<unknown>;
}

const found = (body: unknown): Reply => ({ ok: true, status: 200, json: () => Promise.resolve(body) });

const planet = {
    fullName: "com.example.sky.Planet",
    namespace: "com.example.sky",
    name: "Planet",
    type: "record",
    path: "com/example/sky/Planet.avsc",
};

let requests: { url: string; init: RequestInit; reply: (reply: Reply) => Promise<void> }[] = [];
const realFetch = window.fetch;
const realConsoleError = console.error;
let errors: unknown[] = [];

beforeEach(() => {
    requests = [];
    errors = [];
    console.error = (...args: unknown[]) => errors.push(args);
    window.fetch = ((url: string, init: RequestInit) => new Promise<Reply>(resolve => {
        requests.push({
            url,
            init,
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

const Names = () => <p>Types: {[...useSchemaIndex().keys()].join(", ")}</p>;

const open = (children = <Names />) => render(<SchemaIndexProvider>{children}</SchemaIndexProvider>);

const loading = () => screen.queryByRole("status", { name: "Loading schema list" });

describe("SchemaIndexProvider", () => {
    it("shows a loading indicator, and nothing else, until the list arrives", () => {
        open();

        expect(loading()).toBeInTheDocument();
        expect(screen.queryByText(/Types:/)).not.toBeInTheDocument();
        expect(requests).toHaveLength(1);
        expect(requests[0].url).toMatch(/\/schema-index\.json$/);
        expect(requests[0].init.cache).toBe("no-cache");
    });

    it("gives its children the loaded list", async () => {
        open();

        await requests[0].reply(found({ schemas: [planet] }));

        expect(screen.getByText("Types: com.example.sky.Planet")).toBeInTheDocument();
        expect(loading()).not.toBeInTheDocument();
    });

    it.each<[string, Reply, string]>([
        [
            "the file is missing",
            { ok: false, status: 404, json: () => Promise.reject(new Error("no body")) },
            "schema-index.json was not found (HTTP 404).",
        ],
        [
            "the file is not JSON",
            { ok: true, status: 200, json: () => Promise.reject(new SyntaxError("bad")) },
            "schema-index.json is not valid JSON.",
        ],
        ["the file has another shape", found([planet]), "schema-index.json is not a schema index."],
    ])("shows an error when %s", async (_case, reply, detail) => {
        open();

        await requests[0].reply(reply);

        expect(screen.getByRole("alert")).toHaveTextContent("Documentation could not be loaded!");
        expect(screen.getByText(detail)).toBeInTheDocument();
        expect(screen.queryByText(/Types:/)).not.toBeInTheDocument();
        expect(loading()).not.toBeInTheDocument();
        expect(errors).toEqual([]);
    });

    it("stops the request when it goes away", () => {
        const { unmount } = open();

        unmount();

        expect(requests[0].init.signal?.aborted).toBe(true);
    });
});

describe("Home", () => {
    const openHome = () => open(<MemoryRouter><Home /></MemoryRouter>);

    it("says when no schemas were found", async () => {
        openHome();

        await requests[0].reply(found({ schemas: [] }));

        expect(screen.getByRole("heading", { name: "No schemas were found" })).toBeInTheDocument();
        expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
        expect(screen.queryByText("Start by selecting or searching for a type")).not.toBeInTheDocument();
    });

    it("offers the search box when there are schemas", async () => {
        openHome();

        await requests[0].reply(found({ schemas: [planet] }));

        expect(screen.getByText("Start by selecting or searching for a type")).toBeInTheDocument();
        expect(screen.getByRole("combobox")).toBeInTheDocument();
        expect(screen.queryByText("No schemas were found")).not.toBeInTheDocument();
    });
});
