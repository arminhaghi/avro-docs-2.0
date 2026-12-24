/** What the parts of the command share. */

/** The name the tool is run as. The "bin" entry of package.json has to name the same. */
export const COMMAND = "avro-docs";

/** The list of schemas, at the root of a site. */
export const INDEX_FILE = "schema-index.json";

/** A failure the user can do something about, so only its message is printed. */
export class CommandError extends Error {}

export interface Io {
    out: (line: string) => void;
    err: (line: string) => void;
    /** The folder holding the prebuilt app. */
    appFolder: string;
}
