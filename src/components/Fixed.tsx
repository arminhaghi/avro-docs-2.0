import { PageHeader, Alert, Tag } from "antd";
import ReactMarkdown from "react-markdown";
import { logicalTypeLabel } from "../schema/describe";
import { NamedDefinition, stringOrEmpty } from "../schema/types";
import { tagColors } from "./TypeTag";

const Fixed = ({ definition }: { definition: NamedDefinition }): JSX.Element => {
    const logical = logicalTypeLabel(definition.schema);

    return (
        <div style={{ padding: "24px" }}>
            <PageHeader
                title={definition.name}
                tags={<Tag color={tagColors.fixed}>FIXED</Tag>}
                style={{
                    paddingLeft: 0,
                }}
            />
            <p>Fully qualified name: <strong>{definition.fullName}</strong></p>
            <code><ReactMarkdown linkTarget="_blank">{stringOrEmpty(definition.schema.doc)}</ReactMarkdown></code>
            <Alert message={`Size ${definition.schema.size}${logical ? `, ${logical}` : ""}`} type="info" showIcon />
        </div>
    );
};

export default Fixed;
