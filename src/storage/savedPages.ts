/**
 * The types a reader has visited or marked as favorites, kept in localStorage: one entry per full
 * name, however its page was reached.
 * Storage can be missing, blocked or hold anything at all, so nothing here may throw.
 */
import { useMemo, useSyncExternalStore } from "react";
import type { SchemaIndex } from "../schema/schemaIndex";
import { isObject, NamedKind } from "../schema/types";

/** What it takes to list a type and link to it without loading a file. */
export interface SavedPage {
    fullName: string;
    /** Full name of the top-level type whose file it was read from. Needed if it has no file of its own. */
    source?: string;
    kind: NamedKind;
}

export const MAX_RECENTS = 20;

/** Whether the site still has a file to show the type from. */
export const isListed = (index: SchemaIndex) => ({ fullName, source }: SavedPage): boolean =>
    index.has(fullName) || (source !== undefined && index.has(source));

/** The route to a listed type: its own file if it has one, else the file it was read from. */
export function savedPagePath({ fullName, source }: SavedPage, index: SchemaIndex): string {
    return index.has(fullName) ? `/${fullName}` : `/${fullName}?source=${source}`;
}

/**
 * GitHub Pages serves many projects from one origin, so keys carry the path the app is served from.
 * The build's base URL is relative ("./"), which only says where that is once resolved against the page.
 */
export function storageKey(list: "recent" | "favorites"): string {
    return `avro-docs:${new URL(import.meta.env.BASE_URL, window.location.href).pathname}:${list}`;
}

/** What could not be stored (storage blocked or full), so that it still works until the page is closed. */
const unsaved = new Map<string, string>();
const listeners = new Set<() => void>();

function readText(key: string): string | null {
    const kept = unsaved.get(key);
    if (kept !== undefined) {
        return kept;
    }
    try {
        return window.localStorage.getItem(key);
    } catch {
        return null;
    }
}

function writeText(key: string, text: string): void {
    try {
        window.localStorage.setItem(key, text);
        unsaved.delete(key);
    } catch {
        unsaved.set(key, text);
    }
    listeners.forEach(listener => listener());
}

function isSavedPage(value: unknown): value is SavedPage {
    if (!isObject(value)) {
        return false;
    }
    const { fullName, source, kind } = value;
    return typeof fullName === "string" && fullName !== ""
        && (source === undefined || typeof source === "string")
        && (kind === "record" || kind === "enum" || kind === "fixed");
}

/**
 * The entries in a stored text. Anything that is not a list of entries counts as empty, and of
 * several with one full name only the first is kept. The next write stores the list that way.
 */
function parse(text: string | null): SavedPage[] {
    let value: unknown;
    try {
        value = JSON.parse(text ?? "[]");
    } catch {
        return [];
    }
    const pages = new Map<string, SavedPage>();
    for (const page of Array.isArray(value) ? value.filter(isSavedPage) : []) {
        if (!pages.has(page.fullName)) {
            pages.set(page.fullName, page);
        }
    }
    return Array.from(pages.values());
}

function storedList(name: "recent" | "favorites") {
    let text: string | null = null;
    let pages: SavedPage[] = [];
    return {
        // The same array until the stored text changes, as useSyncExternalStore requires.
        read(): SavedPage[] {
            const next = readText(storageKey(name));
            if (next !== text) {
                text = next;
                pages = parse(next);
            }
            return pages;
        },
        write(next: SavedPage[]): void {
            writeText(storageKey(name), JSON.stringify(next));
        },
    };
}

const recents = storedList("recent");
const favorites = storedList("favorites");

/** Most recently visited first. */
export const readRecents = (): SavedPage[] => recents.read();

/** In the reader's own order. */
export const readFavorites = (): SavedPage[] => favorites.read();

const isSameAs = (page: SavedPage) => (other: SavedPage): boolean => other.fullName === page.fullName;

export function recordVisit(page: SavedPage): void {
    const isSame = isSameAs(page);
    recents.write([page, ...readRecents().filter(other => !isSame(other))].slice(0, MAX_RECENTS));
}

export function removeRecent(page: SavedPage): void {
    const isSame = isSameAs(page);
    recents.write(readRecents().filter(other => !isSame(other)));
}

export function clearRecents(): void {
    recents.write([]);
}

export function removeFavorite(page: SavedPage): void {
    const isSame = isSameAs(page);
    favorites.write(readFavorites().filter(other => !isSame(other)));
}

/** A new favorite goes to the end of the list. */
export function toggleFavorite(page: SavedPage): void {
    if (readFavorites().some(isSameAs(page))) {
        removeFavorite(page);
    } else {
        favorites.write([...readFavorites(), page]);
    }
}

/**
 * Swaps a favorite with the one before (-1) or after (1) it. Favorites that are not shown are
 * passed over and stay where they are, so that every move can be seen.
 */
export function moveFavorite(page: SavedPage, step: -1 | 1, isShown: (other: SavedPage) => boolean = () => true): void {
    const list = [...readFavorites()];
    const from = list.findIndex(isSameAs(page));
    if (from < 0) {
        return;
    }
    let to = from + step;
    while (list[to] && !isShown(list[to])) {
        to += step;
    }
    if (!list[to]) {
        return;
    }
    [list[from], list[to]] = [list[to], list[from]];
    favorites.write(list);
}

/** Calls back on changes made here and, through the storage event, in other tabs. */
function subscribe(onChange: () => void): () => void {
    listeners.add(onChange);
    window.addEventListener("storage", onChange);
    return () => {
        listeners.delete(onChange);
        window.removeEventListener("storage", onChange);
    };
}

function useListed(read: () => SavedPage[], index: SchemaIndex): SavedPage[] {
    const pages = useSyncExternalStore(subscribe, read);
    return useMemo(() => pages.filter(isListed(index)), [pages, index]);
}

export const useRecents = (index: SchemaIndex): SavedPage[] => useListed(readRecents, index);

export const useFavorites = (index: SchemaIndex): SavedPage[] => useListed(readFavorites, index);

/** Goes by everything stored, listed or not, as toggling a favorite does. */
export const useIsFavorite = (page: SavedPage): boolean =>
    useSyncExternalStore(subscribe, readFavorites).some(isSameAs(page));
