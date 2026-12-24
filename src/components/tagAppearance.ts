import type { TagProps } from "antd";
import type { TypeKind } from "../schema/describe";

/** The named grey, #808080, is too light for the white text on it; this is the lightest grey that passes 4.5:1. */
const GREY = "#767676";

const tagColors: { [kind in TypeKind]: string } = {
    null: "red",
    primitive: "blue",
    logical: GREY,
    record: "geekblue",
    enum: "purple",
    fixed: "magenta",
    array: "green",
    map: "volcano",
    union: "orange",
    reference: GREY,
    unknown: GREY,
};

/**
 * antd writes an outlined tag's text in the seventh shade of its hue, which on these hues' pale fill
 * falls short of 4.5:1. They take the eighth shade, the next darker one, instead.
 */
const textColors: { [color: string]: string | undefined } = {
    green: "#237804",
    volcano: "#ad2102",
    orange: "#ad4e00",
};

/** Colour of the tag for a kind of type. antd's preset colours are outlined; grey is solid. */
export function tagAppearance(kind: TypeKind): Pick<TagProps, "color" | "variant" | "style"> {
    const color = tagColors[kind];
    const text = textColors[color];
    return { color, variant: color === GREY ? "solid" : "outlined", style: text ? { color: text } : undefined };
}
