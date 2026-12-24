import { Tag } from "antd";
import type { JSX, ReactNode } from "react";
import type { NamedKind } from "../schema/types";
import { tagAppearance } from "./tagAppearance";

interface PropsType {
    name: string;
    kind: NamedKind;
    /** A control that belongs to the name, shown right after it. */
    toggle?: ReactNode;
    /** Controls for the page, shown at the far end of the row. */
    children?: ReactNode;
}

/** The heading of a type's page: its name, followed by what kind of type it is. */
const PageTitle = ({ name, kind, toggle, children }: PropsType): JSX.Element => (
    <div className="page-title">
        <h2>{name}</h2>
        {toggle}
        <Tag {...tagAppearance(kind)}>{kind.toUpperCase()}</Tag>
        {children && <div className="page-title-actions">{children}</div>}
    </div>
);

export default PageTitle;
