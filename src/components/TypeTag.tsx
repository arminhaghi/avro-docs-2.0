import { Tag, Tooltip } from "antd";
import { Fragment, type JSX } from "react";
import { Link } from "react-router";
import type { TypeDescription } from "../schema/describe";
import BreakableName from "./BreakableName";
import { tagAppearance } from "./tagAppearance";

const TypeTag = ({ type }: { type: TypeDescription }): JSX.Element => (
    <Tooltip title={type.tooltip} mouseEnterDelay={0.4} styles={{ root: { maxWidth: 360 } }}>
        <Tag {...tagAppearance(type.kind)}>
            {type.parts.map((part, i) => (
                <Fragment key={i}>
                    {part.link
                        ? <Link to={part.link}><BreakableName name={part.text} /></Link>
                        : <BreakableName name={part.text} />}
                </Fragment>
            ))}
        </Tag>
    </Tooltip>
);

/** A union is shown as one tag per branch; any other type as a single tag. */
const TypeTags = ({ type }: { type: TypeDescription }): JSX.Element => (
    <div className="type-tags">
        {type.branches
            ? type.branches.map((branch, i) => (
                // "OR" and the branch after it wrap as one, so that a line cannot end with "OR".
                <span key={i} className="union-branch">
                    {i > 0 && <span>OR</span>}
                    <TypeTag type={branch} />
                </span>
            ))
            : <TypeTag type={type} />}
    </div>
);

export default TypeTags;
