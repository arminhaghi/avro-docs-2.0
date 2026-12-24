import { act, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Home from "./Home";
import AppLayout from "./components/AppLayout";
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
    document.title = "Avro Docs";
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

        expect(screen.getByRole("alert")).toHaveTextContent("Documentation could not be loaded");
        // There is nowhere to lead: the home page needs the same file.
        expect(screen.queryByRole("link")).not.toBeInTheDocument();
        expect(document.title).toBe("Avro Docs");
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
        expect(screen.queryByText("Start by selecting or searching for a schema")).not.toBeInTheDocument();
    });

    it("offers the search box when there are schemas", async () => {
        openHome();

        await requests[0].reply(found({ schemas: [planet] }));

        expect(screen.getByText("Start by selecting or searching for a schema")).toBeInTheDocument();
        expect(screen.getByRole("combobox")).toBeInTheDocument();
        expect(screen.queryByText("No schemas were found")).not.toBeInTheDocument();
    });
});

describe("site details", () => {
    const openHome = () => open(<MemoryRouter><Home /></MemoryRouter>);
    const openPage = () => open(<MemoryRouter><AppLayout><p>A schema page</p></AppLayout></MemoryRouter>);
    const reply = (site: object) => requests[0].reply(found({ ...site, schemas: [planet] }));
    const footer = () => document.querySelector(".site-details")!;
    const items = () => Array.from(footer().children, item => item.textContent);

    const site = { title: "Sky Survey", repoUrl: "https://example.com/sky", release: "1.4.2" };

    const expectNewTab = (link: HTMLElement, href: string) => {
        expect(link).toHaveAttribute("href", href);
        expect(link).toHaveAttribute("target", "_blank");
        expect(link).toHaveAttribute("rel", "noopener noreferrer");
    };

    const expectCustomFooter = () => {
        expect(items()).toEqual(["Release 1.4.2", "Schema repository", "Built with Avro Docs"]);
        expectNewTab(screen.getByRole("link", { name: "Schema repository" }), "https://example.com/sky");
        expectNewTab(screen.getByRole("link", { name: "Avro Docs" }), "https://github.com/arminhaghi/avro-docs");
    };

    it("shows the title, release and repository on a schema page", async () => {
        openPage();

        await reply(site);

        const heading = screen.getByRole("heading", { level: 1 });
        expect(heading).toHaveTextContent("Sky Survey");
        expect(heading).toHaveAttribute("title", "Sky Survey");
        expect(document.title).toBe("Sky Survey");
        expectCustomFooter();
    });

    it("shows them on the home page", async () => {
        openHome();

        await reply(site);

        expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Sky Survey");
        expect(document.title).toBe("Sky Survey");
        expectCustomFooter();
    });

    it("leaves a default home page as it was", async () => {
        openHome();

        await reply({});

        expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Avro Docs");
        expect(document.title).toBe("Avro Docs");
        expect(footer()).toBeNull();
        expect(screen.queryByRole("link")).not.toBeInTheDocument();
    });

    it("has no footer on a default schema page", async () => {
        openPage();

        await reply({});

        expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Avro Docs");
        expect(footer()).toBeNull();
        expect(screen.queryByRole("contentinfo")).not.toBeInTheDocument();
    });

    it("keeps the plain credit under the default title, whatever else is set", async () => {
        openHome();

        await reply({ release: "v2", title: "Avro Docs" });

        expect(items()).toEqual(["Release v2", "Avro Docs"]);
        expect(screen.queryByRole("link")).not.toBeInTheDocument();
    });

    it("ignores values it cannot use", async () => {
        openPage();

        await reply({ title: "a".repeat(81), repoUrl: "javascript:alert(1)", release: 7 });

        expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Avro Docs");
        expect(footer()).toBeNull();
        expect(document.querySelector("a[href^='javascript']")).toBeNull();
    });

    it("shows markup in a title or release as the text it is", async () => {
        openHome();

        await reply({ title: "<img src=x onerror=alert(1)>", release: "<b>2</b>" });

        expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("<img src=x onerror=alert(1)>");
        expect(document.title).toBe("<img src=x onerror=alert(1)>");
        expect(screen.getByText("Release <b>2</b>")).toBeInTheDocument();
        expect(document.querySelector("img[src='x'], .site-details b")).toBeNull();
    });
});
