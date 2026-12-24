import { Alert } from "antd";
import type { JSX } from "react";
import { logicalTypeLabel } from "../schema/describe";
import type { NamedDefinition } from "../schema/types";

/** The body of a fixed type's page: its size. */
const Fixed = ({ definition }: { definition: NamedDefinition }): JSX.Element => {
    const logical = logicalTypeLabel(definition.schema);

    return <Alert title={`Size ${definition.schema.size}${logical ? `, ${logical}` : ""}`} type="info" showIcon />;
};

export default Fixed;
