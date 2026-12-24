import { Tag } from "antd";
import type { JSX } from "react";
import type { NamedKind } from "../schema/types";
import { tagAppearance } from "./tagAppearance";

/** The heading of a type's page: its name, followed by what kind of type it is. */
const PageTitle = ({ name, kind }: { name: string; kind: NamedKind }): JSX.Element => (
    <div className="page-title">
        <h2>{name}</h2>
        <Tag {...tagAppearance(kind)}>{kind.toUpperCase()}</Tag>
    </div>
);

export default PageTitle;
