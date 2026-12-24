import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSchemaIndex, IndexEntry } from "../schema/schemaIndex";
import {
    clearRecents,
    isListed,
    MAX_RECENTS,
    moveFavorite,
    readFavorites,
    readRecents,
    recordVisit,
    removeFavorite,
    removeRecent,
    SavedPage,
    savedPagePath,
    storageKey,
    toggleFavorite,
    useFavorites,
    useRecents,
} from "./savedPages";

const page = (name: string, extra: Partial<SavedPage> = {}): SavedPage =>
    ({ fullName: `com.example.${name}`, kind: "record", ...extra });

const names = (pages: SavedPage[]) => pages.map(p => p.fullName.replace("com.example.", ""));

const entry = (name: string): IndexEntry =>
    ({ fullName: `com.example.${name}`, namespace: "com.example", name, type: "record", path: `${name}.avsc` });

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe("recently viewed", () => {
    it("lists the latest visit first and each page once", () => {
        recordVisit(page("A"));
        recordVisit(page("B"));
        recordVisit(page("A"));

        expect(names(readRecents())).toEqual(["A", "B"]);
    });

    it("has one entry for a type however it was reached, with the latest route", () => {
        recordVisit(page("Hash", { source: "com.example.A" }));
        recordVisit(page("B"));
        recordVisit(page("Hash", { source: "com.example.B" }));

        expect(readRecents()).toEqual([page("Hash", { source: "com.example.B" }), page("B")]);

        recordVisit(page("Hash"));
        expect(readRecents()).toEqual([page("Hash"), page("B")]);
    });

    it("can lose one entry, which leaves the others in their order", () => {
        ["A", "B", "C"].forEach(name => recordVisit(page(name)));
        toggleFavorite(page("B"));

        removeRecent(page("B", { source: "com.example.A" }));

        expect(names(readRecents())).toEqual(["C", "A"]);
        expect(names(JSON.parse(localStorage.getItem(storageKey("recent"))!))).toEqual(["C", "A"]);
        expect(names(readFavorites())).toEqual(["B"]);

        recordVisit(page("B"));
        expect(names(readRecents())).toEqual(["B", "C", "A"]);
    });

    it(`keeps the last ${MAX_RECENTS}`, () => {
        for (let i = 1; i <= MAX_RECENTS + 3; i++) {
            recordVisit(page(`T${i}`));
        }

        expect(readRecents()).toHaveLength(MAX_RECENTS);
        expect(names(readRecents())[0]).toBe(`T${MAX_RECENTS + 3}`);
        expect(names(readRecents())).not.toContain("T3");
    });

    it("can be cleared, which leaves favorites alone", () => {
        recordVisit(page("A"));
        toggleFavorite(page("A"));

        clearRecents();

        expect(readRecents()).toEqual([]);
        expect(names(readFavorites())).toEqual(["A"]);
    });
});

describe("favorites", () => {
    beforeEach(() => ["A", "B", "C"].forEach(name => toggleFavorite(page(name))));

    it("adds to the end, without a limit", () => {
        for (let i = 0; i < 50; i++) {
            toggleFavorite(page(`T${i}`));
        }

        expect(readFavorites()).toHaveLength(53);
        expect(names(readFavorites()).slice(0, 4)).toEqual(["A", "B", "C", "T0"]);
    });

    it("removes a page that is toggled again, or removed", () => {
        toggleFavorite(page("B"));
        removeFavorite(page("A"));

        expect(names(readFavorites())).toEqual(["C"]);
    });

    it("keeps the source a type was starred with, and is removed from any route", () => {
        const starred = page("Hash", { source: "com.example.A" });
        toggleFavorite(starred);
        recordVisit(page("Hash", { source: "com.example.B" }));

        expect(readFavorites()).toContainEqual(starred);

        toggleFavorite(page("Hash", { source: "com.example.B" }));
        expect(names(readFavorites())).toEqual(["A", "B", "C"]);
    });

    it("moves one position at a time and stops at the ends", () => {
        moveFavorite(page("C"), -1);
        expect(names(readFavorites())).toEqual(["A", "C", "B"]);

        moveFavorite(page("A"), 1);
        expect(names(readFavorites())).toEqual(["C", "A", "B"]);

        moveFavorite(page("C"), -1);
        moveFavorite(page("B"), 1);
        moveFavorite(page("Nope"), 1);
        expect(names(readFavorites())).toEqual(["C", "A", "B"]);
    });

    it("passes over a favorite that is not shown, which stays where it is", () => {
        moveFavorite(page("C"), -1, other => other.fullName !== "com.example.B");

        expect(names(readFavorites())).toEqual(["C", "B", "A"]);
    });

    it("stays in the order it was left in", () => {
        moveFavorite(page("B"), 1);

        expect(names(JSON.parse(localStorage.getItem(storageKey("favorites"))!))).toEqual(["A", "C", "B"]);
    });
});

describe("links", () => {
    const index = createSchemaIndex(["A", "B"].map(entry));

    it("go to a type's own file when it has one, however it was reached", () => {
        expect(savedPagePath(page("B"), index)).toBe("/com.example.B");
        expect(savedPagePath(page("B", { source: "com.example.A" }), index)).toBe("/com.example.B");
    });

    it("name the file of a type that has none of its own", () => {
        expect(savedPagePath(page("Hash", { source: "com.example.A" }), index))
            .toBe("/com.example.Hash?source=com.example.A");
    });
});

describe("pruning", () => {
    const index = createSchemaIndex(["A"].map(entry));

    it("keeps a type that has a file of its own or whose source file is listed", () => {
        const listed = [
            page("A"),
            page("A", { source: "com.example.Gone" }),
            page("Hash", { source: "com.example.A" }),
        ];
        const gone = [page("Gone"), page("Hash", { source: "com.example.Gone" })];

        expect([...listed, ...gone].filter(isListed(index))).toEqual(listed);
    });

    it("applies to what is read, and leaves storage as it is", () => {
        [page("A"), page("Gone")].forEach(p => {
            recordVisit(p);
            toggleFavorite(p);
        });

        expect(names(renderHook(() => useRecents(index)).result.current)).toEqual(["A"]);
        expect(names(renderHook(() => useFavorites(index)).result.current)).toEqual(["A"]);
        expect(names(readFavorites())).toEqual(["A", "Gone"]);
    });
});

describe("storage", () => {
    const index = createSchemaIndex(["A", "B"].map(entry));

    it("uses keys that carry the path the app is served from", () => {
        const url = window.location.href;
        // As the built site has it; see vite.config.ts.
        vi.stubEnv("BASE_URL", "./");

        window.history.replaceState(null, "", "/some-project/index.html#/com.example.A");
        expect(storageKey("recent")).toBe("avro-docs:/some-project/:recent");

        window.history.replaceState(null, "", "/other-project/#/");
        expect(storageKey("favorites")).toBe("avro-docs:/other-project/:favorites");

        vi.unstubAllEnvs();
        window.history.replaceState(null, "", url);
    });

    it.each([
        ["not JSON", "{nope"],
        ["not a list", "{\"fullName\":\"com.example.A\"}"],
        ["a list of names", "[\"com.example.A\"]"],
        ["pages without a kind", "[{\"fullName\":\"com.example.A\"}]"],
        ["null", "null"],
    ])("treats %s as empty, and can be written again", (_what, text) => {
        localStorage.setItem(storageKey("recent"), text);
        localStorage.setItem(storageKey("favorites"), text);

        expect(readRecents()).toEqual([]);
        expect(readFavorites()).toEqual([]);

        recordVisit(page("A"));
        toggleFavorite(page("A"));
        expect(names(readRecents())).toEqual(["A"]);
        expect(names(readFavorites())).toEqual(["A"]);
    });

    it("keeps the good entries of a partly bad list", () => {
        localStorage.setItem(storageKey("favorites"), JSON.stringify([page("A"), null, { fullName: 3 }, page("B")]));

        expect(names(readFavorites())).toEqual(["A", "B"]);
    });

    // Entries used to be told apart by their source as well, so one type could be stored twice.
    it("keeps the first of two entries for one type, and stores the list so at the next write", () => {
        const first = page("Hash", { source: "com.example.A" });
        const doubled = JSON.stringify([first, page("A"), page("Hash", { source: "com.example.B" }), page("Hash")]);
        localStorage.setItem(storageKey("recent"), doubled);
        localStorage.setItem(storageKey("favorites"), doubled);

        expect(readRecents()).toEqual([first, page("A")]);
        expect(readFavorites()).toEqual([first, page("A")]);

        recordVisit(page("B"));
        toggleFavorite(page("B"));
        expect(JSON.parse(localStorage.getItem(storageKey("recent"))!)).toEqual([page("B"), first, page("A")]);
        expect(JSON.parse(localStorage.getItem(storageKey("favorites"))!)).toEqual([first, page("A"), page("B")]);
    });

    it("works until the page is closed when storage is blocked", () => {
        const blocked = () => {
            throw new DOMException("blocked", "SecurityError");
        };
        vi.spyOn(window, "localStorage", "get").mockImplementation(blocked);

        expect(readRecents()).toEqual([]);
        expect(() => recordVisit(page("A"))).not.toThrow();
        toggleFavorite(page("B"));
        expect(names(readRecents())).toEqual(["A"]);
        expect(names(readFavorites())).toEqual(["B"]);

        vi.restoreAllMocks();
        clearRecents();
        toggleFavorite(page("B"));
    });

    it("does not throw when there is no storage at all", () => {
        vi.spyOn(window, "localStorage", "get").mockReturnValue(undefined as unknown as Storage);

        expect(readFavorites()).toEqual([]);
        expect(() => clearRecents()).not.toThrow();

        vi.restoreAllMocks();
        clearRecents();
    });

    it("picks up what another tab stores", () => {
        const { result } = renderHook(() => useFavorites(index));
        expect(result.current).toEqual([]);

        act(() => {
            localStorage.setItem(storageKey("favorites"), JSON.stringify([page("B")]));
            window.dispatchEvent(new StorageEvent("storage", { key: storageKey("favorites") }));
        });

        expect(names(result.current)).toEqual(["B"]);
    });

    it("keeps returning the same list while nothing changes", () => {
        recordVisit(page("A"));

        expect(readRecents()).toBe(readRecents());
    });
});
