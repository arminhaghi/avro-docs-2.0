import { Table } from "antd";
import { useMemo, type JSX } from "react";
import { EnumColumns } from "../models/TableColumns";
import { buildEnumRows } from "../schema/rows";
import { NamedDefinition, stringOrEmpty } from "../schema/types";
import Markdown from "./Markdown";
import PageTitle from "./PageTitle";

const Enum = ({ definition }: { definition: NamedDefinition }): JSX.Element => {
    const rows = useMemo(() => buildEnumRows(definition), [definition]);

    return (
        <div style={{ padding: "24px" }}>
            <PageTitle name={definition.name} kind="enum" />
            <p>Fully qualified name: <strong>{definition.fullName}</strong></p>
            <div className="type-doc"><Markdown text={stringOrEmpty(definition.schema.doc)} /></div>
            <Table bordered columns={EnumColumns} dataSource={rows} pagination={false} />
        </div>
    );
};

export default Enum;
