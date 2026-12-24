import { Badge, type TableColumnsType } from "antd";
import type { JSX } from "react";
import BreakableName from "../components/BreakableName";
import Collapsible from "../components/Collapsible";
import Markdown from "../components/Markdown";
import TypeTags from "../components/TypeTag";
import type { TypeDescription } from "../schema/describe";
import type { EnumRow, FieldRow } from "../schema/rows";

/** A default is written as compact JSON; an expanded one is laid out. */
const DefaultValue = ({ value }: { value: string }): JSX.Element => (
    <Collapsible lines={3} className="default-value">
        {(expanded: boolean) => expanded ? JSON.stringify(JSON.parse(value), null, 2) : value}
    </Collapsible>
);

/**
 * The widths are shares of the table, the same on every page whatever its rows hold. On a wide table the
 * stylesheet sets each variable to what its share comes to at that point, so that the column stops growing.
 * Documentation has what the others leave.
 */
export const RecordColumns: TableColumnsType<Omit<FieldRow, "children" | "enumRows">> = [
    {
        title: "Name",
        dataIndex: "name",
        key: "name",
        width: "var(--record-name-width, 20%)",
        render: (name: string): JSX.Element => <span className="field-name"><BreakableName name={name} /></span>,
    },
    {
        title: "Data type",
        dataIndex: "type",
        key: "type",
        width: "var(--record-type-width, 19%)",
        render: (type: TypeDescription): JSX.Element => <TypeTags type={type} />,
    },
    {
        title: "Default",
        dataIndex: "defaultValue",
        key: "default",
        width: "var(--record-default-width, 24%)",
        render: (value: string) => value && <DefaultValue value={value} />,
    },
    {
        title: "Documentation",
        dataIndex: "doc",
        key: "docs",
        render: (text: string) => text && (
            <Collapsible lines={6} className="field-doc">
                <Markdown text={text} />
            </Collapsible>
        ),
    },
];

export const EnumColumns: TableColumnsType<EnumRow> = [
    {
        title: "Symbols",
        dataIndex: "option",
        key: "option",
        render: (option: EnumRow["option"]): JSX.Element => (
            <>
                <span className="symbol-name"><BreakableName name={option.title} /></span>
                {option.default ? <Badge offset={[40, 0]} count="default" style={{ backgroundColor: "var(--readable-blue)" }} /> : null}
            </>
        ),
    },
];
