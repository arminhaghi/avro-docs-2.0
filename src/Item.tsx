import { Spin } from "antd";
import { useEffect, useMemo, useState, type JSX } from "react";
import { useParams, useLocation } from "react-router";
import Enum from "./components/Enum";
import ErrorBoundary from "./components/ErrorBoundary";
import ErrorMessage from "./components/ErrorMessage";
import Fixed from "./components/Fixed";
import Record from "./components/Record";
import TypePage from "./components/TypePage";
import { useSchemaIndex } from "./context/data";
import { collectNamedTypes, toNamedDefinition } from "./schema/collect";
import { schemaUrl } from "./schema/schemaIndex";
import { standaloneSchema } from "./schema/standalone";

interface PageProps {
    item: string;
    source: string | undefined;
}

type LoadState =
    | { status: "loading" }
    | { status: "loaded"; schema: unknown }
    | { status: "failed"; message: string };

const NOT_FOUND = "Schema not found!";
const UNREADABLE = "Schema could not be loaded!";

/** Turns a loaded file into what the page shows, or undefined if the file is not a schema. */
function readSchema(schema: unknown, { item, source }: PageProps) {
    const topLevel = toNamedDefinition(schema, "");
    if (!topLevel) {
        return undefined;
    }
    const definitions = collectNamedTypes(schema);
    const definition = source ? definitions.get(item) : topLevel;
    // The whole file for its top-level type; a nested type as a schema of its own.
    const shown = definition && (definition.schema === schema ? schema : standaloneSchema(schema, definition.fullName));
    return {
        definition,
        json: JSON.stringify(shown, null, 2),
        context: { sourceName: source ?? item, definitions },
    };
}

/** Loads and shows one type. Remounted on every navigation, so it never carries state over. */
const SchemaPage = ({ item, source }: PageProps): JSX.Element => {
    const index = useSchemaIndex();
    const path = index.get(source ?? item)?.path;
    const [state, setState] = useState<LoadState>({ status: "loading" });

    useEffect(() => {
        if (path === undefined) {
            return;
        }
        // Aborting on cleanup also makes sure a late response is ignored.
        const controller = new AbortController();
        const load = async () => {
            try {
                const response = await fetch(schemaUrl(import.meta.env.BASE_URL, path), {
                    headers: { Accept: "application/json" },
                    signal: controller.signal,
                });
                const next: LoadState = response.ok
                    ? { status: "loaded", schema: await response.json() }
                    : { status: "failed", message: NOT_FOUND };
                if (!controller.signal.aborted) {
                    setState(next);
                }
            } catch (error) {
                if (!controller.signal.aborted) {
                    console.error(error);
                    setState({ status: "failed", message: UNREADABLE });
                }
            }
        };
        load();
        return () => controller.abort();
    }, [path]);

    const page = useMemo(
        () => state.status === "loaded" ? readSchema(state.schema, { item, source }) : undefined,
        [state, item, source],
    );

    if (path === undefined) {
        return <ErrorMessage message={NOT_FOUND} detail={`There is no schema file for ${source ?? item}.`} />;
    }
    if (state.status === "loading") {
        return (
            <div className="schema-loading" role="status" aria-label="Loading schema">
                <Spin size="large" />
            </div>
        );
    }
    if (state.status === "failed") {
        return <ErrorMessage message={state.message} detail={path} />;
    }
    if (!page) {
        return <ErrorMessage message={UNREADABLE} detail={`${path} does not define a named type.`} />;
    }

    const { definition, context, json } = page;
    if (!definition) {
        return <ErrorMessage message={NOT_FOUND} detail={`${item} is not defined in ${path}.`} />;
    }
    const body = () => {
        switch (definition.kind) {
        case "enum":
            return <Enum definition={definition} />;
        case "fixed":
            return <Fixed definition={definition} />;
        default:
            return <Record definition={definition} context={context} />;
        }
    };
    const saved = { fullName: item, source, kind: definition.kind };
    return <TypePage definition={definition} page={saved} json={json}>{body()}</TypePage>;
};

const Item = (): JSX.Element => {
    // The route that renders this page always has the parameter.
    const item = useParams<{ item: string }>().item!;
    const source = new URLSearchParams(useLocation().search).get("source") || undefined;

    return (
        <ErrorBoundary key={`${item}?${source ?? ""}`}>
            <SchemaPage item={item} source={source} />
        </ErrorBoundary>
    );
};

export default Item;
