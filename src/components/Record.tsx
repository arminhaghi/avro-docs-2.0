import { Table, type TableColumnsType } from "antd";
import { useMemo, type JSX } from "react";
import { EnumColumns, RecordColumns } from "../models/TableColumns";
import type { SchemaContext } from "../schema/describe";
import { buildFieldRows, type EnumRow, type FieldRow } from "../schema/rows";
import type { NamedDefinition } from "../schema/types";

interface PropsType {
    definition: NamedDefinition;
    context: SchemaContext;
}

/** Space, in pixels, by which each level of nesting is indented. */
const INDENT = 24;

/**
 * The table is a tree: a record field's children are its own fields. An enum field has a single
 * child instead, a row that spans the table and holds the list of symbols.
 */
type TableRow = Omit<FieldRow, "children" | "enumRows"> & {
    children?: TableRow[];
    symbols?: { depth: number; rows: EnumRow[] };
};

function toTableRows(fields: FieldRow[], depth = 0): TableRow[] {
    return fields.map(({ enumRows, children, ...field }) => ({
        ...field,
        children: enumRows
            ? [{ ...field, key: `${field.key}/symbols`, symbols: { depth: depth + 1, rows: enumRows } }]
            : children && toTableRows(children, depth + 1),
    }));
}

const columns: TableColumnsType<TableRow> = RecordColumns.map((column, columnIndex) => ({
    ...column,
    onCell: ({ symbols }) => {
        if (!symbols) {
            return {};
        }
        if (columnIndex > 0) {
            return { colSpan: 0 };
        }
        return {
            colSpan: RecordColumns.length,
            className: "symbols-cell",
            // The cell's own padding, plus the indent of a field at this depth.
            style: { paddingInlineStart: 16 + symbols.depth * INDENT },
        };
    },
    render: (value, row, index) => {
        if (row.symbols) {
            return columnIndex === 0
                ? <Table bordered columns={EnumColumns} dataSource={row.symbols.rows} pagination={false} />
                : null;
        }
        return column.render ? column.render(value, row, index) : value;
    },
}));

/** The body of a record's page: the table of its fields. */
const Record = ({ definition, context }: PropsType): JSX.Element => {
    const rows = useMemo(() => toTableRows(buildFieldRows(definition, context)), [definition, context]);

    return (
        <Table
            bordered
            columns={columns}
            dataSource={rows}
            pagination={false}
            // Lets the table scroll sideways on narrow screens instead of widening the page.
            scroll={{ x: 640 }}
            expandable={{ indentSize: INDENT }}
        />
    );
};

export default Record;
