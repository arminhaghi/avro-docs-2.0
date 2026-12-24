import { Select, SelectProps } from "antd";
import { useMemo, useState, type JSX } from "react";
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
    // The text typed in the box. antd empties it when the list closes, but not through onSearch on a choice.
    const [query, setQuery] = useState("");

    const options = useMemo(() => groupByNamespace(index).map(group => ({
        label: <h3>{group.label}</h3>,
        // With a type open, antd highlights the first value that starts with the query. A heading
        // without a value reads as "undefined" there, so a query like "u" would highlight the heading.
        value: "",
        // antd would otherwise key every heading by that value. ":" cannot occur in a type name.
        key: `namespace:${group.label}`,
        options: group.entries.map(entry => ({ label: entry.name, value: entry.fullName })),
    })), [index]);

    return (
        <Select
            {...props}
            className={`schema-search ${props.className ?? ""}`}
            // The list is drawn outside the box, so its styles need a name of their own.
            classNames={{ popup: { root: "schema-search-popup" } }}
            // Group headings have an empty value, so only types are matched, by full name.
            showSearch={{
                searchValue: query,
                onSearch: setQuery,
                filterOption: (input, option) => String((option as { value?: string })?.value ?? "").toLowerCase().includes(input.toLowerCase()),
            }}
            allowClear
            // Enter opens the first match of a query. Without one it must not open an arbitrary type.
            defaultActiveFirstOption={query !== ""}
            aria-label="Search for a schema"
            value={item}
            options={options}
            notFoundContent={<p style={{ color: "#a53a00" }}>No matching schemas</p>}
            onSelect={value => {
                setQuery("");
                navigate(`/${value}`);
            }}
            onChange={(value: string | undefined) => {
                if (value === undefined && location.pathname !== "/") {
                    navigate("/");
                }
            }}
        />
    );
};

export default SchemaSearch;
