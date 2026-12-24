/**
 * Splits an identifier where a line may break in it: after a dot or an underscore, and before a capital
 * that starts a new word, as in camel|Case or URL|Path.
 */
export const identifierParts = (name: string): string[] =>
    name.split(/(?<=[._])(?=[^._])|(?<=[a-z])(?=[A-Z])|(?<=[A-Z0-9])(?=[A-Z][a-z])/);
