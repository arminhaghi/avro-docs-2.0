import { Tag, Tooltip } from "antd";
import { Fragment, type JSX } from "react";
import { Link } from "react-router";
import type { TypeDescription } from "../schema/describe";
import { tagAppearance } from "./tagAppearance";

const TypeTag = ({ type }: { type: TypeDescription }): JSX.Element => (
    <Tooltip title={type.tooltip} mouseEnterDelay={0.4}>
        <Tag {...tagAppearance(type.kind)}>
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
