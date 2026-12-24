import type { TagProps } from "antd";
import type { TypeKind } from "../schema/describe";

const tagColors: { [kind in TypeKind]: string } = {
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

/** Colour of the tag for a kind of type. antd's preset colours are outlined; grey is solid. */
export function tagAppearance(kind: TypeKind): Pick<TagProps, "color" | "variant"> {
    const color = tagColors[kind];
    return { color, variant: color === "grey" ? "solid" : "outlined" };
}
