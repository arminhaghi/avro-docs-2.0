import * as fs from "node:fs";
import path from "node:path";
import { buildIndex, SchemaFile } from "../src/schema/schemaIndex";

const schemaDirectory = "./public/avro";
const outputFile = "./src/schema-index.json";

function findSchemaFiles(directory: string): string[] {
    return fs.readdirSync(directory).flatMap(file => {
        const fullPath = path.join(directory, file);
        if (fs.statSync(fullPath).isDirectory()) {
            return findSchemaFiles(fullPath);
        }
        return file.endsWith(".avsc") ? [fullPath] : [];
    });
}

const files: SchemaFile[] = findSchemaFiles(schemaDirectory).map(file => ({
    path: path.relative(schemaDirectory, file).split(path.sep).join("/"),
    content: fs.readFileSync(file, "utf8"),
}));

const { entries, warnings } = buildIndex(files);
warnings.forEach(warning => console.warn(`Warning: ${warning}`));

fs.writeFileSync(outputFile, `${JSON.stringify(entries, null, 2)}\n`);
console.log(`Indexed ${entries.length} of ${files.length} schema files into ${outputFile}`);
