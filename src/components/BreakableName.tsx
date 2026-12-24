import { Fragment, type JSX } from "react";
import { identifierParts } from "../utils/identifierParts";

/** A name that may wrap between its words. The break points add no characters, so a copy is exact. */
const BreakableName = ({ name }: { name: string }): JSX.Element => (
    <>
        {identifierParts(name).map((part, i) => (
            <Fragment key={i}>
                {i > 0 && <wbr />}
                {part}
            </Fragment>
        ))}
    </>
);

export default BreakableName;
