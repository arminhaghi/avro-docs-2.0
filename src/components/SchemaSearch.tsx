import { Select, SelectProps } from "antd";
import { useMemo, type JSX } from "react";
import { useLocation, useNavigate, useParams } from "react-router";
import { useSchemaIndex } from "../context/data";
import { groupByNamespace } from "../schema/schemaIndex";

type PropsType = Pick<SelectProps, "autoFocus" | "className" | "placeholder" | "size" | "style">;

/** The search box over all top-level types, used on the home page and in the header. */
const SchemaSearch = (props: PropsType): JSX.Element => {
    const index = useSchemaIndex();
    const navigate = useNavigate();
    const { item } = useParams<{ item?: string }>();
    const location = useLocation();

    const options = useMemo(() => groupByNamespace(index).map(group => ({
        label: <h3>{group.label}</h3>,
        options: group.entries.map(entry => ({ label: entry.name, value: entry.fullName })),
    })), [index]);

    return (
        <Select
            {...props}
            // Group headings have no value, so only types are matched, by full name.
            showSearch={{
                filterOption: (input, option) => String((option as { value?: string })?.value ?? "").toLowerCase().includes(input.toLowerCase()),
            }}
            allowClear
            defaultActiveFirstOption={false}
            value={item}
            options={options}
            notFoundContent={<p style={{ color: "#a53a00" }}>No Match Found!</p>}
            onSelect={value => navigate(`/${value}`)}
            onChange={(value: string | undefined) => {
                if (value === undefined && location.pathname !== "/") {
                    navigate("/");
                }
            }}
        />
    );
};

export default SchemaSearch;
