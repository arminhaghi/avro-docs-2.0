import { Tag, Tooltip } from "antd";
import { Fragment } from "react";
import { Link } from "react-router-dom";
import type { TypeDescription, TypeKind } from "../schema/describe";

export const tagColors: { [kind in TypeKind]: string } = {
    null: "red",
    primitive: "blue",
    logical: "grey",
    record: "geekblue",
    enum: "purple",
    fixed: "magenta",
    array: "green",
    map: "volcano",
    union: "orange",
    reference: "grey",
    unknown: "grey",
};

const TypeTag = ({ type }: { type: TypeDescription }): JSX.Element => (
    <Tooltip title={type.tooltip} mouseEnterDelay={0.4}>
        <Tag color={tagColors[type.kind]}>
            {type.parts.map((part, i) => (
                <Fragment key={i}>
                    {part.link ? <Link to={part.link}>{part.text}</Link> : part.text}
                </Fragment>
            ))}
        </Tag>
    </Tooltip>
);

/** A union is shown as one tag per branch; any other type as a single tag. */
const TypeTags = ({ type }: { type: TypeDescription }): JSX.Element => {
    if (!type.branches) {
        return <TypeTag type={type} />;
    }
    return (
        <>
            {type.branches.map((branch, i) => (
                <Fragment key={i}>
                    {i > 0 && <>OR&nbsp;&nbsp;</>}
                    <TypeTag type={branch} />
                </Fragment>
            ))}
        </>
    );
};

export default TypeTags;
