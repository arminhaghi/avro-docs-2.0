import { Badge } from "antd";
import ReactMarkdown from "react-markdown";
import TypeTags from "../components/TypeTag";
import type { TypeDescription } from "../schema/describe";
import type { EnumRow } from "../schema/rows";

export const RecordColumns = [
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
        render: (text: string): JSX.Element => <ReactMarkdown linkTarget="_blank">{text}</ReactMarkdown>,
    },
];

export const EnumColumns = [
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
