import { PageHeader, Table, Tag } from "antd";
import { useMemo } from "react";
import ReactMarkdown from "react-markdown";
import { EnumColumns, RecordColumns } from "../models/TableColumns";
import type { SchemaContext } from "../schema/describe";
import { buildFieldRows } from "../schema/rows";
import { NamedDefinition, stringOrEmpty } from "../schema/types";
import { tagColors } from "./TypeTag";

interface PropsType {
    definition: NamedDefinition;
    context: SchemaContext;
}

const Record = ({ definition, context }: PropsType): JSX.Element => {
    const rows = useMemo(() => buildFieldRows(definition, context), [definition, context]);

    return (
        <div style={{ padding: "24px" }}>
            <PageHeader
                title={definition.name}
                tags={<Tag color={tagColors.record}>RECORD</Tag>}
                style={{
                    paddingLeft: 0,
                }}
            />
            <p>Fully qualified name: <strong>{definition.fullName}</strong></p>
            <code><ReactMarkdown linkTarget="_blank">{stringOrEmpty(definition.schema.doc)}</ReactMarkdown></code>
            <Table
                bordered
                columns={RecordColumns}
                dataSource={rows}
                pagination={false}
                // Lets the table scroll sideways on narrow screens instead of widening the page.
                scroll={{ x: 640 }}
                expandable={{
                    expandRowByClick: false,
                    expandedRowRender: (row) => {
                        if (row.enumRows) {
                            return <Table bordered columns={EnumColumns} dataSource={row.enumRows} pagination={false} />;
                        }
                    },
                    rowExpandable: (row) => row.enumRows !== undefined || row.children !== undefined,
                }}
            />
        </div>
    );
};

export default Record;
