import * as fs from "node:fs";
import path from "node:path";
import type { SiteInfo } from "../src/schema/siteInfo";
import { CommandError, COMMAND, INDEX_FILE } from "./command";
import { withTitle } from "./page";
import { assertSchemaFolder, indexJson, isSameFile, loadSchemas, statIfPresent } from "./schemaFiles";

export interface BuildOptions {
    schemaFolder: string;
    outFolder: string;
    appFolder: string;
    site?: SiteInfo;
}

export interface BuildResult {
    /** How many schema files were found, and how many types are listed. */
    total: number;
    indexed: number;
    warnings: string[];
}

/**
 * Refuses any folder that a build could harm: only a new or empty one, or an earlier output.
 * So a mistyped folder never has files deleted from it.
 */
function checkOutputFolder(outFolder: string, schemaFolder: string): void {
    const out = statIfPresent(outFolder);
    if (!out) {
        return;
    }
    if (!out.isDirectory()) {
        throw new CommandError(`The output path ${outFolder} is not a folder.`);
    }

    // Folders are compared as they are on disk, so that links and letter case do not hide a match.
    const schemas = fs.realpathSync(schemaFolder);
    for (let folder = schemas; ; folder = path.dirname(folder)) {
        if (isSameFile(statIfPresent(folder), out)) {
            const relation = folder === schemas ? "is" : "contains";
            throw new CommandError(`The output folder ${outFolder} ${relation} the schema folder. Choose a separate folder.`);
        }
        if (folder === path.dirname(folder)) {
            break;
        }
    }

    const isEarlierOutput = ["index.html", INDEX_FILE].every(name => statIfPresent(path.join(outFolder, name))?.isFile());
    if (!isEarlierOutput && fs.readdirSync(outFolder).length > 0) {
        throw new CommandError(
            `The output folder ${outFolder} is not empty and was not made by ${COMMAND}. Choose an empty or new folder.`,
        );
    }
}

/** Writes the site: the prebuilt app, the schema files and their list. */
export function buildSite({ schemaFolder, outFolder, appFolder, site = {} }: BuildOptions): BuildResult {
    assertSchemaFolder(schemaFolder);
    const appPage = path.join(appFolder, "index.html");
    if (!statIfPresent(appPage)) {
        throw new CommandError(`The prebuilt app is missing from ${appFolder}.`);
    }
    checkOutputFolder(outFolder, schemaFolder);
    // Read before anything is written, so that a failure here leaves the output folder as it was.
    const { files, entries, warnings } = loadSchemas(schemaFolder, outFolder);

    fs.mkdirSync(outFolder, { recursive: true });
    // What an earlier build wrote and this one may not. Anything else, such as a CNAME file, stays.
    for (const name of ["avro", "assets", INDEX_FILE]) {
        fs.rmSync(path.join(outFolder, name), { recursive: true, force: true });
    }
    // These two mark the folder as an output, so they go first: a build that stops part way can be run again.
    fs.writeFileSync(path.join(outFolder, "index.html"), withTitle(fs.readFileSync(appPage, "utf8"), site.title));
    fs.writeFileSync(path.join(outFolder, INDEX_FILE), indexJson(entries, site));
    // The page is written above, with its title.
    fs.cpSync(appFolder, outFolder, { recursive: true, filter: source => path.resolve(source) !== path.resolve(appPage) });
    for (const file of files) {
        const target = path.join(outFolder, "avro", file.path);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.copyFileSync(path.join(schemaFolder, file.path), target);
    }

    return { total: files.length, indexed: entries.length, warnings };
}
