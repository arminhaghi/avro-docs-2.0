import { Table } from "antd";
import { useMemo, type JSX } from "react";
import { EnumColumns } from "../models/TableColumns";
import { buildEnumRows } from "../schema/rows";
import type { NamedDefinition } from "../schema/types";

/** The body of an enum's page: its symbols. */
const Enum = ({ definition }: { definition: NamedDefinition }): JSX.Element => {
    const rows = useMemo(() => buildEnumRows(definition), [definition]);

    return <Table bordered columns={EnumColumns} dataSource={rows} pagination={false} />;
};

export default Enum;
