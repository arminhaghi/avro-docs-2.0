import { Spin } from "antd";
import { createContext, use, useEffect, useLayoutEffect, useState, type JSX, type ReactNode } from "react";
import ErrorMessage from "../components/ErrorMessage";
import { createSchemaIndex, readSchemaIndex, SchemaIndex } from "../schema/schemaIndex";
import { DEFAULT_TITLE, SiteInfo } from "../schema/siteInfo";

/** Filled in by SchemaIndexProvider; tests provide their own index through it. */
export const SchemaIndexContext = createContext<SchemaIndex>(createSchemaIndex([]));

export function useSchemaIndex(): SchemaIndex {
    return use(SchemaIndexContext);
}

/** Filled in by SchemaIndexProvider from the same file. */
export const SiteInfoContext = createContext<SiteInfo>({});

export function useSiteInfo(): SiteInfo {
    return use(SiteInfoContext);
}

const tabTitle = ({ title = DEFAULT_TITLE }: SiteInfo, page?: string): string => page ? `${page} \u00b7 ${title}` : title;

/** Names the browser tab after a page, so that history and bookmarks can be told apart, until the page goes. */
export function useTabTitle(page: string): void {
    const site = useSiteInfo();

    useEffect(() => {
        document.title = tabTitle(site, page);
        return () => {
            document.title = tabTitle(site);
        };
    }, [site, page]);
}

const INDEX_FILE = "schema-index.json";

type LoadState =
    | { status: "loading" }
    | { status: "loaded"; index: SchemaIndex; site: SiteInfo }
    | { status: "failed"; detail: string };

async function loadIndex(signal: AbortSignal): Promise<LoadState> {
    // The file changes whenever the site is rebuilt, so a cached copy is checked with the server first.
    const response = await fetch(`${import.meta.env.BASE_URL}${INDEX_FILE}`, { cache: "no-cache", signal });
    if (!response.ok) {
        return { status: "failed", detail: `${INDEX_FILE} was not found (HTTP ${response.status}).` };
    }
    let body: unknown;
    try {
        body = await response.json();
    } catch {
        return { status: "failed", detail: `${INDEX_FILE} is not valid JSON.` };
    }
    const read = readSchemaIndex(body);
    return read
        ? { status: "loaded", index: createSchemaIndex(read.entries), site: read.site }
        : { status: "failed", detail: `${INDEX_FILE} is not a schema index.` };
}

/** Loads the list of schemas once, and shows the app when it has arrived. */
export function SchemaIndexProvider({ children }: { children: ReactNode }): JSX.Element {
    const [state, setState] = useState<LoadState>({ status: "loading" });

    useEffect(() => {
        const controller = new AbortController();
        const load = async () => {
            try {
                const next = await loadIndex(controller.signal);
                if (!controller.signal.aborted) {
                    setState(next);
                }
            } catch (error) {
                if (!controller.signal.aborted) {
                    console.error(error);
                    setState({ status: "failed", detail: `${INDEX_FILE} could not be loaded.` });
                }
            }
        };
        load();
        return () => controller.abort();
    }, []);

    // A layout effect runs before the effects of the pages below, so a title that one of them sets is kept.
    useLayoutEffect(() => {
        if (state.status === "loaded") {
            document.title = tabTitle(state.site);
        }
    }, [state]);

    if (state.status === "loading") {
        return (
            <div className="schema-loading" role="status" aria-label="Loading schema list">
                <Spin size="large" />
            </div>
        );
    }
    if (state.status === "failed") {
        return (
            <div className="page-error">
                <ErrorMessage message="Documentation could not be loaded" detail={state.detail} />
            </div>
        );
    }
    return (
        <SiteInfoContext value={state.site}>
            <SchemaIndexContext value={state.index}>{children}</SchemaIndexContext>
        </SiteInfoContext>
    );
}
