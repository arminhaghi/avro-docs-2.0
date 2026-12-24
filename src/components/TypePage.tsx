import { Segmented } from "antd";
import { useEffect, type JSX, type ReactNode } from "react";
import { useSearchParams } from "react-router";
import { useTabTitle } from "../context/data";
import { NamedDefinition, stringOrEmpty } from "../schema/types";
import { recordVisit, SavedPage } from "../storage/savedPages";
import Collapsible from "./Collapsible";
import CopySchemaButton from "./CopySchemaButton";
import FavoriteButton from "./FavoriteButton";
import Markdown from "./Markdown";
import PageTitle from "./PageTitle";

interface PropsType {
    definition: NamedDefinition;
    /** How this page is remembered. */
    page: SavedPage;
    /** The type's schema as text: what the JSON view shows and what is copied. */
    json: string;
    /** The documentation view of the type. */
    children: ReactNode;
}

const views = [{ label: "Docs", value: "docs" }, { label: "JSON", value: "json" }];

/** A type's page: what all kinds of type share, around the body of the chosen view. */
const TypePage = ({ definition, page, json, children }: PropsType): JSX.Element => {
    // The view is part of the URL, so that it can be linked to and Back returns to the other one.
    const [searchParams, setSearchParams] = useSearchParams();
    const view = searchParams.get("view") === "json" ? "json" : "docs";

    const changeView = (next: string) => setSearchParams(current => {
        const params = new URLSearchParams(current);
        if (next === "json") {
            params.set("view", next);
        } else {
            params.delete("view");
        }
        return params;
    });

    useTabTitle(definition.name);
    const doc = stringOrEmpty(definition.schema.doc);

    // This is only rendered when a type is shown, which is what counts as a visit.
    const { fullName, source, kind } = page;
    useEffect(() => {
        recordVisit({ fullName, source, kind });
    }, [fullName, source, kind]);

    return (
        <div style={{ padding: "24px" }}>
            <PageTitle
                name={definition.name}
                kind={definition.kind}
                toggle={<FavoriteButton page={page} name={definition.name} />}
            >
                <CopySchemaButton text={json} />
                <Segmented aria-label="View" options={views} value={view} onChange={changeView} />
            </PageTitle>
            <p>Fully qualified name: <strong>{definition.fullName}</strong></p>
            {doc && (
                <Collapsible lines={7} className="type-doc">
                    <Markdown text={doc} />
                </Collapsible>
            )}
            {view === "json" ? <pre className="schema-json"><code>{json}</code></pre> : children}
        </div>
    );
};

export default TypePage;
