import { describe, expect, it } from "vitest";
import { plainSummary } from "./summary";

describe("plainSummary", () => {
    it.each([
        ["nothing", "", ""],
        ["plain text", "A name.", "A name."],
        ["only the first paragraph", "First one.\n\nSecond one.", "First one."],
        ["one line out of a paragraph's lines", "First\r\nsecond  \nthird\\\nfourth.", "First second third fourth."],
        ["without emphasis", "A **bold**, *slanted*, __strong__ and _plain_ word, ***all three***.", "A bold, slanted, strong and plain word, all three."],
        ["without nested emphasis", "**_Both_ ways**", "Both ways"],
        ["without code marks, keeping the code", "Set `snake_case_` and ``a ` tick``, not `**this**`.", "Set snake_case_ and a ` tick, not **this**."],
        ["underscores and asterisks that are not syntax", "ON_HOLD, a__b__c and 3 * 4 * 5", "ON_HOLD, a__b__c and 3 * 4 * 5"],
        ["without escapes", "\\*not slanted\\* and \\`not code\\`", "*not slanted* and `not code`"],
        ["a link's text", "See [the **guide**](https://example.com/a_(b) \"Title\").", "See the guide."],
        ["a reference link's text", "See [the guide][g] and [notes][].\n\n[g]: https://example.com", "See the guide and notes."],
        ["an image's text", "![A still](still.png) from the film.", "A still from the film."],
        ["an address in angle brackets", "At <https://example.com/x_y_>.", "At https://example.com/x_y_."],
        ["past headings", "# Title\n## Another ##\nThe text.\n### Next", "The text."],
        ["past an underlined heading", "Title\n=====\n\nThe text.", "The text."],
        ["a heading when there is nothing else", "## Only a *heading*", "Only a heading"],
        ["past code blocks and rules", "```json\n{\"a\": 1}\n```\n\n---\n\n    indented\n\nThe text.", "The text."],
        ["a paragraph up to a list", "Before you start:\n- one\n- two", "Before you start:"],
        ["the first item of a list", "- one\n- two", "one"],
        ["the first item of a numbered list", "1. **Inspect** it.\n2. Repair it.", "Inspect it."],
        ["a quote without its marks", "> Restore what was.\n> Do not improve.\n\nMore.", "Restore what was. Do not improve."],
        ["a paragraph up to a quote", "As they said:\n> No.", "As they said:"],
    ])("gives %s", (_what, markdown, expected) => {
        expect(plainSummary(markdown)).toBe(expected);
    });

    it("cuts a long paragraph after a whole word, with an ellipsis", () => {
        const summary = plainSummary("word, ".repeat(100));

        expect(summary).toBe(`${"word, ".repeat(32)}word\u2026`);
        expect(summary.length).toBeLessThanOrEqual(201);
    });

    it("keeps a word that ends exactly at the limit, and cuts a word longer than it", () => {
        const fits = `${"a".repeat(195)} bbbb`;

        expect(plainSummary(fits)).toBe(fits);
        expect(plainSummary(`${fits} more`)).toBe(`${fits}\u2026`);
        expect(plainSummary("a".repeat(300))).toBe(`${"a".repeat(200)}\u2026`);
    });
});
