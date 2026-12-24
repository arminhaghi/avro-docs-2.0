/** Checks what publishing the package would send: the built app and command, and nothing else. */
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

/** The package is about 380 kB packed; this leaves room to grow, but not for a stray large file. */
const SIZE_LIMIT = 500 * 1024;

const output = JSON.parse(execSync("npm pack --dry-run --json --ignore-scripts", { encoding: "utf8" }));
// One entry per package: a list, or an object keyed by name in newer versions of npm.
const [packed] = Object.values(output) as { files: { path: string; size: number }[]; size: number; unpackedSize: number }[];
const paths = packed.files.map(file => file.path);
const manifest = JSON.parse(readFileSync("package.json", "utf8"));

const problems = [
    ...paths
        .filter(path => !["package.json", "README.md", "LICENSE.TXT"].includes(path) && !path.startsWith("dist/"))
        .map(path => `${path} does not belong in the package`),
    ...["dist/cli.js", "dist/app/index.html"]
        .filter(path => !paths.includes(path))
        .map(path => `${path} is missing; run "npm run build:package" first`),
    ...paths.some(path => /^dist\/app\/assets\/.+\.js$/.test(path)) ? [] : ["dist/app/assets/ has no script"],
    ...paths.filter(path => path.endsWith(".avsc")).map(path => `${path} is a schema file`),
    ...paths.filter(path => path.split("/").pop() === "schema-index.json").map(path => `${path} is a schema list`),
    ...["dependencies", "optionalDependencies", "peerDependencies"]
        .filter(key => Object.keys(manifest[key] ?? {}).length > 0)
        .map(key => `package.json has ${key}; what the app needs belongs in devDependencies`),
    ...packed.size > SIZE_LIMIT ? [`the packed size, ${packed.size} bytes, is over the limit of ${SIZE_LIMIT}`] : [],
];

const kilobytes = (bytes: number) => `${(bytes / 1024).toFixed(1)} kB`;
console.log(`${paths.length} files, ${kilobytes(packed.size)} packed, ${kilobytes(packed.unpackedSize)} unpacked`);
for (const problem of problems) {
    console.error(`Error: ${problem}`);
}
process.exitCode = problems.length > 0 ? 1 : 0;
