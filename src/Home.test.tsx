import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Home from "./Home";
import { SchemaIndexContext, SchemaIndexProvider } from "./context/data";
import { createSchemaIndex, IndexEntry } from "./schema/schemaIndex";
import { readFavorites, readRecents, recordVisit, SavedPage, storageKey, toggleFavorite } from "./storage/savedPages";

const entry = (name: string): IndexEntry => (
    { fullName: `com.example.${name}`, namespace: "com.example", name, type: "record", path: `files/${name}.avsc` }
);

const names = ["Title", "Person", "Rating", ...Array.from({ length: 20 }, (_, i) => `Award${i}`)];

const page = (name: string, extra: Partial<SavedPage> = {}): SavedPage =>
    ({ fullName: `com.example.${name}`, kind: "record", ...extra });

beforeEach(() => localStorage.clear());

let url = "";

const open = () => {
    const Location = () => {
        const { pathname, search } = useLocation();
        url = pathname + search;
        return null;
    };
    return render(
        <SchemaIndexContext value={createSchemaIndex(names.map(entry))}>
            <MemoryRouter>
                <Routes>
                    <Route path="/" element={<Home />} />
                    <Route path="/:item" element={null} />
                </Routes>
                <Location />
            </MemoryRouter>
        </SchemaIndexContext>,
    );
};

const section = (name: "Favorites" | "Recently viewed") => screen.queryByRole("region", { name });

/** The names on a section's cards, from the top. */
const cards = (name: "Favorites" | "Recently viewed") =>
    within(section(name)!).getAllByRole("link").map(link => link.querySelector(".saved-name")!.textContent);

const button = (name: string) => screen.getByRole("button", { name });

/** What is announced for a section. The one for recently viewed pages outlasts its section. */
const announced = () => screen.getAllByRole("status").map(status => status.textContent).join("");

/** Presses a button as the keyboard does: it has focus when it is activated. */
const press = (name: string) => {
    button(name).focus();
    fireEvent.click(button(name));
};

describe("Home", () => {
    it("has no sections for a first-time visitor", () => {
        open();

        expect(screen.getByRole("combobox")).toHaveFocus();
        expect(screen.queryByRole("region")).not.toBeInTheDocument();
        expect(screen.queryByRole("list")).not.toBeInTheDocument();
    });

    it("lists favorites above recently viewed pages, which leave the favorites out", () => {
        ["Title", "Person", "Rating"].forEach(name => recordVisit(page(name)));
        toggleFavorite(page("Person"));

        open();

        expect(screen.getAllByRole("region")).toEqual([section("Favorites"), section("Recently viewed")]);
        expect(cards("Favorites")).toEqual(["Person"]);
        expect(cards("Recently viewed")).toEqual(["Rating", "Title"]);
    });

    it("has no recently viewed section when everything viewed is a favorite", () => {
        recordVisit(page("Title"));
        toggleFavorite(page("Title"));

        open();

        expect(section("Favorites")).toBeInTheDocument();
        expect(section("Recently viewed")).not.toBeInTheDocument();
    });

    it("shows all of the last twenty", () => {
        names.forEach(name => recordVisit(page(name)));

        open();

        expect(cards("Recently viewed")).toHaveLength(20);
    });

    it("leaves out pages whose file is gone", () => {
        [page("Gone"), page("Genre", { source: "com.example.Gone" })].forEach(gone => {
            recordVisit(gone);
            toggleFavorite(gone);
        });

        open();

        expect(screen.queryByRole("region")).not.toBeInTheDocument();
    });

    it("links a type that has its own file to it, however it was reached", () => {
        recordVisit(page("Person", { source: "com.example.Title" }));
        open();

        const link = screen.getByRole("link", { name: /Person/ });
        expect(link).toHaveAttribute("href", "/com.example.Person");
        expect(link).toHaveAttribute("title", "com.example.Person");
    });

    it("leaves a favorite out of recently viewed, whatever route either was reached by", () => {
        toggleFavorite(page("Person", { source: "com.example.Title" }));
        recordVisit(page("Person"));
        open();

        expect(cards("Favorites")).toEqual(["Person"]);
        expect(section("Recently viewed")).not.toBeInTheDocument();
    });

    it("shows one card for a type that was stored twice", () => {
        const twice = [page("Person", { source: "com.example.Title" }), page("Person")];
        localStorage.setItem(storageKey("recent"), JSON.stringify(twice));
        open();

        expect(cards("Recently viewed")).toEqual(["Person"]);
    });

    it("links a card to its page, with the source of a nested type, and keeps the buttons outside the link", () => {
        toggleFavorite(page("Genre", { source: "com.example.Title", kind: "enum" }));
        open();

        const link = within(section("Favorites")!).getByRole("link", { name: /Genre com.example enum/ });
        expect(link).toHaveAttribute("href", "/com.example.Genre?source=com.example.Title");
        expect(link).toHaveAttribute("title", "com.example.Genre, defined in com.example.Title");
        expect(within(link).queryByRole("button")).not.toBeInTheDocument();

        fireEvent.click(link);
        expect(url).toBe("/com.example.Genre?source=com.example.Title");
    });

    it("clears recently viewed pages and keeps favorites", () => {
        recordVisit(page("Title"));
        recordVisit(page("Person"));
        toggleFavorite(page("Person"));
        open();

        fireEvent.click(button("Clear recently viewed"));

        expect(section("Recently viewed")).not.toBeInTheDocument();
        expect(cards("Favorites")).toEqual(["Person"]);
        expect(readRecents()).toEqual([]);
        expect(url).toBe("/");
    });

    it("shows what another tab has visited", () => {
        open();

        act(() => {
            recordVisit(page("Rating"));
            window.dispatchEvent(new StorageEvent("storage"));
        });

        expect(cards("Recently viewed")).toEqual(["Rating"]);
    });
});

describe("removing a recently viewed page", () => {
    beforeEach(() => ["Title", "Person", "Rating"].forEach(name => recordVisit(page(name))));

    it("removes only its card, without navigating, and announces it", () => {
        open();
        const remove = button("Remove Person from recently viewed");
        expect(remove.closest("a")).toBeNull();

        press("Remove Person from recently viewed");

        expect(cards("Recently viewed")).toEqual(["Rating", "Title"]);
        expect(readRecents().map(p => p.fullName)).toEqual(["com.example.Rating", "com.example.Title"]);
        expect(announced()).toBe("Person removed from recently viewed");
        expect(url).toBe("/");
    });

    it("moves focus to the card that takes its place, or to the one before the last", () => {
        open();

        press("Remove Rating from recently viewed");
        expect(button("Remove Person from recently viewed")).toHaveFocus();

        recordVisit(page("Award0"));
        press("Remove Title from recently viewed");
        expect(button("Remove Person from recently viewed")).toHaveFocus();
    });

    it("leaves the section out once the last card is gone, and still announces it", () => {
        toggleFavorite(page("Title"));
        open();

        press("Remove Rating from recently viewed");
        press("Remove Person from recently viewed");

        expect(section("Recently viewed")).not.toBeInTheDocument();
        expect(announced()).toBe("Person removed from recently viewed");
        expect(document.body).toHaveFocus();
        expect(readRecents().map(p => p.fullName)).toEqual(["com.example.Title"]);
    });

    it("is not offered on favorites", () => {
        toggleFavorite(page("Title"));
        open();

        expect(within(section("Favorites")!).queryByRole("button", { name: /recently viewed/ })).not.toBeInTheDocument();
    });
});

describe("reordering favorites", () => {
    beforeEach(() => ["Title", "Person", "Rating"].forEach(name => toggleFavorite(page(name))));

    it("cannot move the first card up or the last one down", () => {
        open();

        expect(button("Move Title up")).toBeDisabled();
        expect(button("Move Title down")).toBeEnabled();
        expect(button("Move Rating up")).toBeEnabled();
        expect(button("Move Rating down")).toBeDisabled();
    });

    it("moves a card one place, keeps focus on the pressed button and announces the position", () => {
        open();

        press("Move Title down");

        expect(cards("Favorites")).toEqual(["Person", "Title", "Rating"]);
        expect(readFavorites().map(p => p.fullName)).toEqual(["com.example.Person", "com.example.Title", "com.example.Rating"]);
        expect(button("Move Title down")).toHaveFocus();
        expect(announced()).toBe("Title moved to position 2 of 3");
        expect(url).toBe("/");
    });

    it("moves focus to the other button when the card reaches an end", () => {
        open();

        press("Move Person down");

        expect(button("Move Person down")).toBeDisabled();
        expect(button("Move Person up")).toHaveFocus();

        press("Move Person up");
        expect(button("Move Person up")).toHaveFocus();
        press("Move Person up");

        expect(cards("Favorites")).toEqual(["Person", "Title", "Rating"]);
        expect(button("Move Person down")).toHaveFocus();
        expect(announced()).toBe("Person moved to position 1 of 3");
    });

    it("passes over a favorite whose file is gone", () => {
        localStorage.clear();
        [page("Title"), page("Gone"), page("Rating")].forEach(toggleFavorite);
        open();

        press("Move Rating up");

        expect(cards("Favorites")).toEqual(["Rating", "Title"]);
        expect(announced()).toBe("Rating moved to position 1 of 2");
    });

    it("removes a card with its star, and moves focus to the next one", () => {
        recordVisit(page("Person"));
        open();

        press("Remove Person from favorites");

        expect(cards("Favorites")).toEqual(["Title", "Rating"]);
        expect(button("Remove Rating from favorites")).toHaveFocus();
        expect(cards("Recently viewed")).toEqual(["Person"]);
        expect(url).toBe("/");

        press("Remove Rating from favorites");
        press("Remove Title from favorites");

        expect(section("Favorites")).not.toBeInTheDocument();
    });
});

describe("before there is a list to check saved pages against", () => {
    beforeEach(() => ["Title", "Person"].forEach(name => {
        recordVisit(page(name));
        toggleFavorite(page(name === "Title" ? "Person" : "Title"));
    }));

    afterEach(() => vi.unstubAllGlobals());

    const stored = () => [localStorage.getItem(storageKey("recent")), localStorage.getItem(storageKey("favorites"))];

    const openWith = (reply: Promise<unknown>) => {
        vi.stubGlobal("fetch", () => reply);
        return render(<SchemaIndexProvider><MemoryRouter><Home /></MemoryRouter></SchemaIndexProvider>);
    };

    const found = (body: unknown) => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) });

    it.each([
        ["is still loading", new Promise(() => undefined), () => screen.getByRole("status", { name: "Loading schema list" })],
        ["could not be loaded", Promise.resolve({ ok: false, status: 404 }), () => screen.getByRole("alert")],
        ["is empty", found({ schemas: [] }), () => screen.getByRole("heading", { name: "No schemas were found" })],
    ])("shows no saved pages and keeps them stored while the list %s", async (_case, reply, shown) => {
        const before = stored();

        await act(async () => {
            openWith(reply);
        });

        expect(shown()).toBeInTheDocument();
        expect(screen.queryByRole("region")).not.toBeInTheDocument();
        expect(screen.queryByRole("list")).not.toBeInTheDocument();
        expect(stored()).toEqual(before);
    });

    it("shows them once the list arrives, under the search box of a site with its own title", async () => {
        const before = stored();

        await act(async () => {
            openWith(found({ title: "Sky Survey", release: "1.4.2", schemas: names.map(entry) }));
        });

        expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Sky Survey");
        expect(cards("Favorites")).toEqual(["Person", "Title"]);
        expect(screen.getByText("Release 1.4.2")).toBeInTheDocument();
        expect(stored()).toEqual(before);
    });
});
