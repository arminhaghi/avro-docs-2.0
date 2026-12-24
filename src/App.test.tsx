/** The whole app, from the address to the tab's title, with the files it fetches answered by the test. */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import App from "./App";

const nomination = {
    type: "record",
    name: "Nomination",
    namespace: "com.example.awards",
    fields: [{ name: "outcome", type: { type: "enum", name: "Outcome", symbols: ["WON", "LOST"] } }],
};

const entry = (name: string) => (
    { fullName: `com.example.awards.${name}`, namespace: "com.example.awards", name, type: "record", path: `${name}.avsc` }
);

const site = { title: "Film Database Schemas", repoUrl: "https://example.com/films" };

/** What each schema file holds. A file that is not listed cannot be read. */
const files: { [name: string]: unknown } = {
    "Nomination.avsc": nomination,
    "List.avsc": ["not a named type"],
};

const realFetch = window.fetch;
const realConsoleError = console.error;

beforeEach(() => {
    localStorage.clear();
    // As index.html has it before the app runs.
    document.title = "From the page";
});

afterEach(() => {
    window.fetch = realFetch;
    console.error = realConsoleError;
    window.history.replaceState(null, "", "/");
});

/** Lets the pending replies and the renders that follow them happen. */
const settle = () => act(() => new Promise<void>(resolve => setTimeout(resolve, 20)));

const open = async (path: string, about: object = site) => {
    const index = { ...about, schemas: ["Nomination", "List", "Broken"].map(entry) };
    window.fetch = ((url: string) => {
        const name = url.split("/").pop()!;
        const body = name === "schema-index.json" ? index : files[name];
        return Promise.resolve({
            ok: true,
            status: 200,
            json: () => body === undefined ? Promise.reject(new SyntaxError("bad")) : Promise.resolve(body),
        });
    }) as unknown as typeof window.fetch;
    window.history.replaceState(null, "", `/#${path}`);
    render(<App />);
    await settle();
};

const go = async (path: string) => {
    await act(async () => {
        window.history.pushState(null, "", `/#${path}`);
        window.dispatchEvent(new PopStateEvent("popstate"));
    });
    await settle();
};

const PAGE = "/com.example.awards.Nomination";
const NESTED = "/com.example.awards.Outcome?source=com.example.awards.Nomination";

describe("tab title", () => {
    it("is the site's title alone on the home page", async () => {
        await open("/");

        expect(document.title).toBe("Film Database Schemas");
    });

    it("names the type of a page, nested or not, in both views, and is restored on leaving", async () => {
        await open(PAGE);
        expect(document.title).toBe("Nomination · Film Database Schemas");

        fireEvent.click(screen.getByRole("radio", { name: "JSON" }));
        await settle();
        expect(document.title).toBe("Nomination · Film Database Schemas");

        await go(NESTED);
        expect(document.title).toBe("Outcome · Film Database Schemas");

        await go("/");
        expect(document.title).toBe("Film Database Schemas");
    });

    it("ends with the default title on a site without its own", async () => {
        await open(PAGE, {});

        expect(document.title).toBe("Nomination · Avro Docs");
    });

    it.each([
        ["a type there is no file for", "/com.example.awards.Nope", "Schema not found"],
        ["a file that does not parse", "/com.example.awards.Broken", "Schema could not be loaded"],
        ["a file that is not a named type", "/com.example.awards.List", "Schema could not be loaded"],
        ["a type the file does not define", "/com.example.awards.Nope?source=com.example.awards.Nomination", "Schema not found"],
    ])("names the problem with %s, on a page that leads home", async (_what, path, message) => {
        console.error = () => undefined;

        await open(path);

        expect(screen.getByRole("alert")).toContainElement(screen.getByRole("heading", { name: message }));
        expect(document.title).toBe(`${message} · Film Database Schemas`);

        fireEvent.click(screen.getByRole("link", { name: "Back to home" }));
        await settle();

        expect(window.location.hash).toBe("#/");
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
        expect(screen.getByText("Start by selecting or searching for a schema")).toBeInTheDocument();
        expect(document.title).toBe("Film Database Schemas");
    });
});

describe("footer of a type's page", () => {
    it("is left out on a default site", async () => {
        await open(PAGE, {});

        expect(screen.getByRole("heading", { name: "Nomination" })).toBeInTheDocument();
        expect(screen.queryByRole("contentinfo")).not.toBeInTheDocument();
    });

    it.each([
        [site, "Schema repositoryBuilt with Avro Docs"],
        [{ release: "1.4.2" }, "Release 1.4.2Avro Docs"],
    ])("says what a site with %o has of its own", async (about, text) => {
        await open(PAGE, about);

        const footer = screen.getByRole("contentinfo");
        expect(footer).toHaveClass("app-footer");
        expect(footer).toHaveTextContent(text);
        expect(footer).not.toHaveAttribute("style");
    });
});
