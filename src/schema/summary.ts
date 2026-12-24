/** About as much as a tooltip can hold before it is in the way. */
const MAX_LENGTH = 200;

const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const BLANK = /^\s*$/;
const HEADING = /^ {0,3}#{1,6}(?:[ \t]+(.*?))??(?:[ \t]+#+)?[ \t]*$/;
const SETEXT_UNDERLINE = /^ {0,3}(?:=+|-+)[ \t]*$/;
const THEMATIC_BREAK = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const REFERENCE_DEFINITION = /^ {0,3}\[[^\]]+\]:[ \t]*\S/;
const INDENTED_CODE = /^(?: {4}|\t)/;
const QUOTE = /^ {0,3}>/;
const LIST_ITEM = /^[ \t]*(?:[-*+]|\d{1,9}[.)])[ \t]+/;
const BLOCK_MARKERS = /^(?:[ \t]*>[ \t]?)*(?:[ \t]*(?:[-*+]|\d{1,9}[.)])[ \t]+)?[ \t]*/;

/**
 * The lines of the first run of text in a Markdown document: a paragraph, or the first item of a list
 * or quote that comes before any. Headings and code blocks are passed over, unless there is nothing else.
 */
function firstParagraph(markdown: string): string {
    const paragraph: string[] = [];
    let heading = "";
    let fence = "";
    let quoted = false;

    for (const line of markdown.split(/\r\n?|\n/)) {
        if (fence) {
            fence = line.trimStart().startsWith(fence) ? "" : fence;
            continue;
        }
        const opening = FENCE.exec(line);
        const title = HEADING.exec(line);
        const text = line.replace(BLOCK_MARKERS, "").trimEnd();
        const started = paragraph.length > 0;

        if (started && SETEXT_UNDERLINE.test(line)) {
            heading ||= paragraph.splice(0).join("\n");
        } else if (opening || title || THEMATIC_BREAK.test(line) || BLANK.test(text)) {
            if (started) {
                break;
            }
            fence = opening?.[1] ?? "";
            heading ||= title?.[1] ?? "";
        } else if (started && (LIST_ITEM.test(line) || (QUOTE.test(line) && !quoted))) {
            break;
        } else if (started || !(REFERENCE_DEFINITION.test(line) || INDENTED_CODE.test(line))) {
            quoted ||= !started && QUOTE.test(line);
            paragraph.push(text);
        }
    }
    return paragraph.join("\n") || heading;
}

/** Removes the syntax from a run of Markdown text, keeping what it says. */
function stripInline(text: string): string {
    // What is escaped or in a code span is set aside first, so that none of it is taken for syntax.
    const literals: string[] = [];
    const setAside = (literal: string) => `\u0000${literals.push(literal) - 1}\u0000`;
    let plain = text.replace(
        /\\([!-/:-@[-`{-~])|(`+)([\s\S]*?[^`])\2(?!`)/g,
        (_match, escaped: string | undefined, _ticks, code: string) => setAside(escaped ?? code),
    );

    plain = plain
        // A backslash at the end of a line only breaks it.
        .replace(/\\$/gm, "")
        // Images and links, inline or by reference, leave their text.
        .replace(/!?\[((?:[^[\]]|\[[^\]]*\])*)\](?:\((?:[^()]|\([^()]*\))*\)|\[[^\]]*\])/g, "$1")
        .replace(/<((?:https?:\/\/|mailto:)[^\s<>]*)>/g, "$1");

    // Emphasis can be nested, so it is taken off in more than one pass. Underscores inside a word are not emphasis.
    for (let pass = 0; pass < 2; pass++) {
        plain = plain
            .replace(/(\*{1,3})(?=[^\s*])([\s\S]*?[^\s*])\1/g, "$2")
            .replace(/(?<![\p{L}\p{N}_])(_{1,3})(?=[^\s_])([\s\S]*?[^\s_])\1(?![\p{L}\p{N}_])/gu, "$2");
    }

    // eslint-disable-next-line no-control-regex
    return plain.replace(/\u0000(\d+)\u0000/g, (_match, index) => literals[Number(index)]);
}

/** A type's documentation as a tooltip shows it: the first paragraph, as plain text, cut between words. */
export function plainSummary(markdown: string): string {
    const text = stripInline(firstParagraph(markdown)).replace(/\s+/g, " ").trim();
    if (text.length <= MAX_LENGTH) {
        return text;
    }
    // One character more than fits, so that a word that ends at the limit is kept.
    const space = text.slice(0, MAX_LENGTH + 1).lastIndexOf(" ");
    const cut = text.slice(0, space > 0 ? space : MAX_LENGTH);
    return `${cut.replace(/[\s.,;:!?-]+$/, "")}\u2026`;
}
