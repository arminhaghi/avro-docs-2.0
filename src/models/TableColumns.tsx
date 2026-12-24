import { Badge, type TableColumnsType } from "antd";
import type { JSX } from "react";
import Markdown from "../components/Markdown";
import TypeTags from "../components/TypeTag";
import type { TypeDescription } from "../schema/describe";
import type { EnumRow, FieldRow } from "../schema/rows";

export const RecordColumns: TableColumnsType<Omit<FieldRow, "children" | "enumRows">> = [
    {
        title: "Name",
        dataIndex: "name",
        key: "name",
    },
    {
        title: "Data Type",
        dataIndex: "type",
        key: "type",
        width: 250,
        render: (type: TypeDescription): JSX.Element => <TypeTags type={type} />,
    },
    {
        title: "Default",
        dataIndex: "defaultValue",
        key: "default",
    },
    {
        title: "Documentation",
        dataIndex: "doc",
        key: "docs",
        render: (text: string): JSX.Element => <Markdown text={text} />,
    },
];

export const EnumColumns: TableColumnsType<EnumRow> = [
    {
        title: "Options",
        dataIndex: "option",
        key: "option",
        render: (option: EnumRow["option"]): JSX.Element => (
            <>
                <span>{option.title}</span>
                {option.default ? <Badge offset={[40, 0]} count="deserialization default value" style={{ backgroundColor: "#108ee9" }} /> : null}
            </>
        ),
    },
];
