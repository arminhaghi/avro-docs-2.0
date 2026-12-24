import { describe, expect, it } from "vitest";
import { identifierParts } from "./identifierParts";

describe("identifierParts", () => {
    it.each([
        ["id", ["id"]],
        ["restorationRationale", ["restoration", "Rationale"]],
        ["SurvivingElement", ["Surviving", "Element"]],
        ["ON_HOLD", ["ON_", "HOLD"]],
        ["generations_from__negative_", ["generations_", "from__", "negative_"]],
        ["com.example.movies", ["com.", "example.", "movies"]],
        ["URLPath", ["URL", "Path"]],
        ["sha256Digest", ["sha256", "Digest"]],
        ["scan4K", ["scan4K"]],
    ])("breaks %s between its words", (name, parts) => {
        expect(identifierParts(name)).toEqual(parts);
    });
});
