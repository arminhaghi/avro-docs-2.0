import { Select, SelectProps } from "antd";
import { useMemo } from "react";
import { useHistory, useParams, useLocation } from "react-router-dom";
import { useSchemaIndex } from "../context/data";
import { groupByNamespace } from "../schema/schemaIndex";

type PropsType = Pick<SelectProps, "autoFocus" | "className" | "placeholder" | "size" | "style">;

/** The search box over all top-level types, used on the home page and in the header. */
const SchemaSearch = (props: PropsType): JSX.Element => {
    const index = useSchemaIndex();
    const history = useHistory();
    const { item } = useParams<{ item?: string }>();
    const location = useLocation();

    const options = useMemo(() => groupByNamespace(index).map(group => ({
        label: <h3>{group.label}</h3>,
        options: group.entries.map(entry => ({ label: entry.name, value: entry.fullName })),
    })), [index]);

    return (
        <Select
            {...props}
            showSearch
            allowClear
            defaultActiveFirstOption={false}
            value={item}
            options={options}
            notFoundContent={<p style={{ color: "#a53a00" }}>No Match Found!</p>}
            // Group headings have no value, so only types are matched, by full name.
            filterOption={(input, option) => String((option as { value?: string })?.value ?? "").toLowerCase().includes(input.toLowerCase())}
            onSelect={(value: string) => history.push(`/${value}`)}
            onChange={(value: string | undefined) => {
                if (value === undefined && location.pathname !== "/") {
                    history.push("/");
                }
            }}
        />
    );
};

export default SchemaSearch;
