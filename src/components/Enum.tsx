import { PageHeader, Table, Tag } from "antd";
import { useMemo } from "react";
import ReactMarkdown from "react-markdown";
import { EnumColumns } from "../models/TableColumns";
import { buildEnumRows } from "../schema/rows";
import { NamedDefinition, stringOrEmpty } from "../schema/types";
import { tagColors } from "./TypeTag";

const Enum = ({ definition }: { definition: NamedDefinition }): JSX.Element => {
    const rows = useMemo(() => buildEnumRows(definition), [definition]);

    return (
        <div style={{ padding: "24px" }}>
            <PageHeader
                title={definition.name}
                tags={<Tag color={tagColors.enum}>ENUM</Tag>}
                style={{
                    paddingLeft: 0,
                }}
            />
            <p>Fully qualified name: <strong>{definition.fullName}</strong></p>
            <code><ReactMarkdown linkTarget="_blank">{stringOrEmpty(definition.schema.doc)}</ReactMarkdown></code>
            <Table bordered columns={EnumColumns} dataSource={rows} pagination={false} />
        </div>
    );
};

export default Enum;
