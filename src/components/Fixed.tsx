import { Alert } from "antd";
import type { JSX } from "react";
import { logicalTypeLabel } from "../schema/describe";
import { NamedDefinition, stringOrEmpty } from "../schema/types";
import Markdown from "./Markdown";
import PageTitle from "./PageTitle";

const Fixed = ({ definition }: { definition: NamedDefinition }): JSX.Element => {
    const logical = logicalTypeLabel(definition.schema);

    return (
        <div style={{ padding: "24px" }}>
            <PageTitle name={definition.name} kind="fixed" />
            <p>Fully qualified name: <strong>{definition.fullName}</strong></p>
            <div className="type-doc"><Markdown text={stringOrEmpty(definition.schema.doc)} /></div>
            <Alert title={`Size ${definition.schema.size}${logical ? `, ${logical}` : ""}`} type="info" showIcon />
        </div>
    );
};

export default Fixed;
