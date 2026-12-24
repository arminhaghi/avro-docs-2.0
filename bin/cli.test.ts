// @vitest-environment node
import * as fs from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { main } from "./cli";
import { withTitle } from "./page";
import { Server, startServer } from "./serve";

// The real server, watched: `serve` gives its caller no handle on it, and a test has to close it.
vi.mock("./serve", async importOriginal => {
    const serve = await importOriginal<typeof import("./serve")>();
    return { ...serve, startServer: vi.fn(serve.startServer) };
});

let root: string;
let appFolder: string;
let schemas: string;
let out: string;
let stdout: string[];
let stderr: string[];

const write = (file: string, content: string) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
};

const read = (file: string): string => fs.readFileSync(file, "utf8");

/** Every file under a folder, relative to it. */
const filesIn = (folder: string): string[] => fs.readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter(entry => !entry.isDirectory())
    .map(entry => path.relative(folder, path.join(entry.parentPath, entry.name)).split(path.sep).join("/"))
    .sort();

const record = (name: string, fields: unknown[] = []) =>
    JSON.stringify({ type: "record", name, namespace: "com.example.sky", fields });

const entry = (name: string, file: string, type = "record") =>
    ({ fullName: `com.example.sky.${name}`, namespace: "com.example.sky", name, type, path: file });

const appPage = "<!doctype html><head><title>Avro Docs</title></head><body><div id=\"root\"></div></body>";

const siteArgs = ["--title", "Sky Survey", "--repo-url", "https://example.com/sky", "--release", "1.4.2"];
const siteInfo = { title: "Sky Survey", repoUrl: "https://example.com/sky", release: "1.4.2" };

const awkwardTitle = "</title><script>alert(\"$&\")</script> & co";
const awkwardElement = "<title>&lt;/title&gt;&lt;script&gt;alert(\"$&amp;\")&lt;/script&gt; &amp; co</title>";

const phase = JSON.stringify({ type: "enum", name: "Phase", namespace: "com.example.sky", symbols: ["NEW", "FULL"] });

const addSchemas = () => {
    write(path.join(schemas, "planets", "Planet.avsc"), record("Planet"));
    write(path.join(schemas, "planets", "moons", "Moon.avsc"), record("Moon"));
    write(path.join(schemas, "Phase.avsc"), phase);
    write(path.join(schemas, "notes.txt"), "Not a schema.");
};

const run = (...args: string[]) => main(args, {
    out: line => stdout.push(line),
    err: line => stderr.push(line),
    appFolder,
});

const build = (...more: string[]) => run("build", "--schemas", schemas, "--out", out, ...more);

const index = () => JSON.parse(read(path.join(out, "schema-index.json")));

beforeEach(() => {
    root = fs.realpathSync(fs.mkdtempSync(path.join(tmpdir(), "schema-cli-")));
    appFolder = path.join(root, "app");
    schemas = path.join(root, "schemas");
    out = path.join(root, "site");
    stdout = [];
    stderr = [];
    write(path.join(appFolder, "index.html"), appPage);
    write(path.join(appFolder, "assets", "app.js"), "console.log(1);");
    fs.mkdirSync(schemas);
});

afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
});

describe("build", () => {
    it("writes the app, the schemas with their folders and the list of them, and nothing else", async () => {
        addSchemas();

        expect(await build()).toBe(0);

        expect(filesIn(out)).toEqual([
            "assets/app.js",
            "avro/Phase.avsc",
            "avro/planets/Planet.avsc",
            "avro/planets/moons/Moon.avsc",
            "index.html",
            "schema-index.json",
        ]);
        expect(index()).toEqual({
            schemas: [
                entry("Moon", "planets/moons/Moon.avsc"),
                entry("Phase", "Phase.avsc", "enum"),
                entry("Planet", "planets/Planet.avsc"),
            ],
        });
        expect(read(path.join(out, "schema-index.json"))).toMatch(/^\{\n {2}"schemas": \[[\s\S]*\}\n$/);
        expect(read(path.join(out, "avro", "planets", "Planet.avsc"))).toBe(record("Planet"));
        expect(read(path.join(out, "index.html"))).toBe(read(path.join(appFolder, "index.html")));
        expect(stderr).toEqual([]);
        expect(stdout).toEqual([`Indexed 3 of 3 schema files. The site was written to ${out}`]);
    });

    it("takes the short option names", async () => {
        addSchemas();

        expect(await run("build", "-s", schemas, "-o", out)).toBe(0);
        expect(index().schemas).toHaveLength(3);
    });

    const addBadSchemas = () => {
        addSchemas();
        write(path.join(schemas, "Broken.avsc"), "{ not json");
        write(path.join(schemas, "Probe.avsc"), record("Probe", [{ name: "target", type: "Planet" }]));
    };

    it("warns about a bad file and one that is not self-contained, and still succeeds", async () => {
        addBadSchemas();

        expect(await build()).toBe(0);

        expect(stderr).toHaveLength(2);
        expect(stderr[0]).toMatch(/^Warning: Skipping Broken\.avsc: not valid JSON/);
        expect(stderr[1]).toBe("Warning: Probe.avsc is not self-contained: it uses but does not define com.example.sky.Planet");
        expect(stdout).toEqual([`Indexed 4 of 5 schema files. The site was written to ${out}`]);
        // A file that is not listed is still copied.
        expect(filesIn(out)).toContain("avro/Broken.avsc");
    });

    it("fails with --strict when there are warnings, after writing the site", async () => {
        addBadSchemas();

        expect(await build("--strict")).toBe(1);

        expect(index().schemas).toHaveLength(4);
        expect(filesIn(out)).toContain("index.html");
        expect(stderr.at(-1)).toBe("Error: There were warnings and --strict was given. The site was still written.");
    });

    it("succeeds with --strict when there are none", async () => {
        addSchemas();

        expect(await build("--strict")).toBe(0);
    });

    it("builds an empty site from a folder without schemas, with a warning", async () => {
        expect(await build()).toBe(0);

        expect(stderr).toEqual([`Warning: No .avsc files were found in ${schemas}`]);
        expect(index()).toEqual({ schemas: [] });
        expect(filesIn(out)).toEqual(["assets/app.js", "index.html", "schema-index.json"]);
    });

    it.each([
        ["does not exist", () => path.join(root, "nowhere")],
        ["is not a folder", () => path.join(appFolder, "index.html")],
    ])("fails, writing nothing, when the schema folder %s", async (problem, folder) => {
        schemas = folder();

        expect(await build()).toBe(1);

        expect(stderr).toEqual([`Error: The schema folder ${schemas} ${problem}.`]);
        expect(fs.existsSync(out)).toBe(false);
    });

    it("skips node_modules, folders that start with a dot, and linked folders", async () => {
        addSchemas();
        write(path.join(schemas, "node_modules", "Comet.avsc"), record("Comet"));
        write(path.join(schemas, "planets", ".drafts", "Nebula.avsc"), record("Nebula"));
        write(path.join(root, "elsewhere", "Quasar.avsc"), record("Quasar"));
        fs.symlinkSync(path.join(root, "elsewhere"), path.join(schemas, "linked"), "junction");

        expect(await build()).toBe(0);

        expect(index().schemas.map((item: { name: string }) => item.name)).toEqual(["Moon", "Phase", "Planet"]);
        expect(filesIn(out).filter(file => file.startsWith("avro/"))).toHaveLength(3);
    });

    describe("output folder", () => {
        it("accepts one that exists and is empty", async () => {
            addSchemas();
            fs.mkdirSync(out);

            expect(await build()).toBe(0);
        });

        it.each([
            ["unrelated files", ["letter.txt", "avro/keep.avsc", "assets/keep.png"]],
            ["only a page", ["index.html", "assets/keep.png"]],
        ])("refuses one with %s, and leaves it alone", async (_case, files) => {
            addSchemas();
            files.forEach(file => write(path.join(out, file), "mine"));

            expect(await build()).toBe(1);

            expect(stderr).toEqual([
                `Error: The output folder ${out} is not empty and was not made by avro-docs. Choose an empty or new folder.`,
            ]);
            expect(filesIn(out)).toEqual([...files].sort());
            files.forEach(file => expect(read(path.join(out, file))).toBe("mine"));
        });

        it("refuses a path that is a file", async () => {
            write(out, "mine");

            expect(await build()).toBe(1);

            expect(stderr).toEqual([`Error: The output path ${out} is not a folder.`]);
            expect(read(out)).toBe("mine");
        });

        it("replaces an earlier output, keeping files that were added to it", async () => {
            addSchemas();
            expect(await build()).toBe(0);
            write(path.join(out, "CNAME"), "sky.example.com");
            write(path.join(out, "assets", "old.js"), "old");
            fs.rmSync(path.join(schemas, "planets", "moons"), { recursive: true });

            expect(await build()).toBe(0);

            expect(filesIn(out)).toEqual([
                "CNAME",
                "assets/app.js",
                "avro/Phase.avsc",
                "avro/planets/Planet.avsc",
                "index.html",
                "schema-index.json",
            ]);
            expect(index().schemas).toHaveLength(2);
        });

        it("leaves itself out of the schemas when it is inside the schema folder", async () => {
            addSchemas();
            out = path.join(schemas, "site");

            expect(await build()).toBe(0);
            expect(await build()).toBe(0);

            expect(stderr).toEqual([]);
            expect(index().schemas).toHaveLength(3);
            expect(fs.existsSync(path.join(out, "avro", "site"))).toBe(false);
        });

        it.each([
            ["is", () => schemas],
            ["contains", () => root],
        ])("is refused when it %s the schema folder", async (relation, folder) => {
            addSchemas();
            // Even as an earlier output, whose avro folder a build would delete.
            write(path.join(folder(), "index.html"), "mine");
            write(path.join(folder(), "schema-index.json"), "mine");
            out = folder();
            const before = filesIn(out);

            expect(await build()).toBe(1);

            expect(stderr).toEqual([`Error: The output folder ${out} ${relation} the schema folder. Choose a separate folder.`]);
            expect(filesIn(out)).toEqual(before);
        });
    });
});

describe("site options", () => {
    beforeEach(() => {
        addSchemas();
    });

    afterEach(async () => {
        for (const started of vi.mocked(startServer).mock.results) {
            await (await started.value as Server).close();
        }
        vi.mocked(startServer).mockClear();
    });

    it("are written to the list, before the schemas, and into the title of the page", async () => {
        expect(await build(...siteArgs)).toBe(0);

        expect(Object.keys(index())).toEqual(["title", "repoUrl", "release", "schemas"]);
        expect(index()).toMatchObject(siteInfo);
        expect(read(path.join(out, "index.html"))).toBe(appPage.replace("Avro Docs", "Sky Survey"));
    });

    it("are each written only when given", async () => {
        expect(await build("--release", "v2")).toBe(0);

        expect(Object.keys(index())).toEqual(["release", "schemas"]);
        expect(read(path.join(out, "index.html"))).toBe(appPage);
    });

    it("leave the output as it was when none is given, also over a build that had them", async () => {
        expect(await build()).toBe(0);
        const plain = read(path.join(out, "schema-index.json"));
        expect(await build(...siteArgs)).toBe(0);

        expect(await build("--title", "", "--repo-url", "  ", "--release=")).toBe(0);

        expect(read(path.join(out, "schema-index.json"))).toBe(plain);
        expect(plain).toBe(`${JSON.stringify({ schemas: index().schemas }, null, 2)}\n`);
        expect(read(path.join(out, "index.html"))).toBe(appPage);
        expect(stderr).toEqual([]);
    });

    it("are trimmed, and the address is written in its normal form", async () => {
        expect(await build("--title", "  Sky Survey\n", "--release", " v2 ", "--repo-url", " HTTP://Example.COM ")).toBe(0);

        expect(index()).toMatchObject({ title: "Sky Survey", release: "v2", repoUrl: "http://example.com/" });
    });

    it("may be as long as their limits", async () => {
        expect(await build("--title", "a".repeat(80), "--release", "1".repeat(40))).toBe(0);
    });

    it("cannot put markup into the built page", async () => {
        expect(await build("--title", awkwardTitle)).toBe(0);

        expect(read(path.join(out, "index.html"))).toBe(appPage.replace("<title>Avro Docs</title>", () => awkwardElement));
        expect(index().title).toBe(awkwardTitle);
    });

    const rejected: [string, string, string][] = [
        ["--title", "a".repeat(81), "can be at most 80 characters"],
        ["--release", "1".repeat(41), "can be at most 40 characters"],
        ["--title", "Sky\nSurvey", "cannot contain control characters, such as line breaks"],
        ["--release", "1\t2", "cannot contain control characters, such as line breaks"],
        ["--repo-url", "javascript:alert(1)", "must be an absolute http: or https: URL"],
        ["--repo-url", "data:text/html,sky", "must be an absolute http: or https: URL"],
        ["--repo-url", "file:///schemas", "must be an absolute http: or https: URL"],
        ["--repo-url", "ftp://example.com/sky", "must be an absolute http: or https: URL"],
        ["--repo-url", "./schemas", "must be an absolute http: or https: URL"],
        ["--repo-url", "example.com/sky/schemas", "must be an absolute http: or https: URL"],
        [
            "--repo-url", "https://ci:secret-token@example.com/sky.git",
            "must not contain a user name or password, because it is shown on the site",
        ],
    ];

    it.each(rejected)("reject %s %j for both commands", async (option, value, problem) => {
        for (const command of [["build", "--out", out], ["serve"]]) {
            stderr = [];

            expect(await run(...command, "--schemas", schemas, option, value)).toBe(2);

            expect(stderr).toEqual([`Error: Option '${option}' ${problem}.`, "Run \"avro-docs --help\" for usage."]);
        }
        expect(fs.existsSync(out)).toBe(false);
        expect(startServer).not.toHaveBeenCalled();
    });

    it("are given to the server, which serves them in the list and the page", async () => {
        expect(await run("serve", "-s", schemas, "-p", "0", "--host", "127.0.0.1", ...siteArgs)).toBe(0);

        const url = stdout[0].split(" at ")[1];
        const list = await (await fetch(new URL("schema-index.json", url))).json();
        expect(Object.keys(list)).toEqual(["title", "repoUrl", "release", "schemas"]);
        expect(list).toMatchObject(siteInfo);
        expect(await (await fetch(url)).text()).toContain("<title>Sky Survey</title>");
    });

    it("cannot put markup into the served page", async () => {
        expect(await run("serve", "-s", schemas, "-p", "0", "--host", "127.0.0.1", "--title", awkwardTitle)).toBe(0);

        const html = await (await fetch(stdout[0].split(" at ")[1])).text();
        expect(html).toContain(awkwardElement);
        expect(html).not.toContain("<script>alert");
    });

    it("are left out of what is served when not given", async () => {
        expect(await run("serve", "-s", schemas, "-p", "0", "--host", "127.0.0.1", "--release", "")).toBe(0);

        const url = stdout[0].split(" at ")[1];
        expect(Object.keys(await (await fetch(new URL("schema-index.json", url))).json())).toEqual(["schemas"]);
        expect(await (await fetch(url)).text()).toContain("<title>Avro Docs</title>");
    });
});

describe("withTitle", () => {
    it("escapes what would be read as markup", () => {
        expect(withTitle("<title>Avro Docs</title>", "a & <b> &amp;")).toBe("<title>a &amp; &lt;b&gt; &amp;amp;</title>");
    });

    it.each(["$&", "$1", "$$", "$'"])("takes %j as it is", title => {
        expect(withTitle("<title>Avro Docs</title>", title)).toBe(`<title>${title.replace("&", "&amp;")}</title>`);
    });

    it("leaves a page without a title element alone", () => {
        expect(withTitle("<head></head>", "Sky")).toBe("<head></head>");
    });
});

describe("usage", () => {
    it.each([
        [["build", "--schemas", "a"], "Missing required option '--out <folder>'."],
        [["build", "--out", "b"], "Missing required option '--schemas <folder>'."],
        [["serve"], "Missing required option '--schemas <folder>'."],
        [["build", "--schemas", "a", "--out", "b", "--subtitle", "Sky"], "Unknown option '--subtitle'."],
        [["build", "--schemas"], "Option '-s, --schemas <value>' argument missing."],
        [["publish"], "Unknown command 'publish'."],
        [["--strict"], "Missing command."],
        [["build", "here", "--schemas", "a", "--out", "b"], "Unexpected argument 'here'."],
        [["serve", "--schemas", "a", "--strict"], "Option '--strict' cannot be used with 'serve'."],
        [["build", "--schemas", "a", "--out", "b", "--port", "1"], "Option '--port' cannot be used with 'build'."],
        [["serve", "--schemas", "a", "--port", "high"], "Invalid port 'high'."],
        [["serve", "--schemas", "a", "--port", "70000"], "Invalid port '70000'."],
    ])("rejects %j with exit code 2", async (args, message) => {
        expect(await run(...args)).toBe(2);

        expect(stderr).toEqual([`Error: ${message}`, "Run \"avro-docs --help\" for usage."]);
        expect(stdout).toEqual([]);
    });

    it.each([[["--help"]], [["-h"]], [["build", "--help"]], [[]]])("prints help for %j", async args => {
        expect(await run(...args)).toBe(0);

        expect(stdout).toHaveLength(1);
        expect(stdout[0]).toContain("avro-docs build --schemas <folder> --out <folder> [--strict]");
        expect(stdout[0]).toContain("avro-docs serve --schemas <folder>");
        expect(stderr).toEqual([]);
    });

    it.each([["--version"], ["-v"]])("prints the version of the package for %s", async flag => {
        expect(await run(flag)).toBe(0);

        expect(stdout).toEqual([JSON.parse(read("package.json")).version]);
    });
});

describe("serve", () => {
    let server: Server | undefined;
    let warnings: string[];

    const start = async (host = "127.0.0.1") => {
        server = await startServer({ schemaFolder: schemas, appFolder, port: 0, host, warn: line => warnings.push(line) });
        return server;
    };

    const get = (file: string, init?: RequestInit) => fetch(new URL(file, server!.url), init);

    beforeEach(() => {
        warnings = [];
        addSchemas();
    });

    afterEach(async () => {
        await server?.close();
        server = undefined;
    });

    it("serves the app with live reload added to the page", async () => {
        await start();

        const page = await get("");
        expect(page.headers.get("content-type")).toBe("text/html; charset=utf-8");
        expect(page.headers.get("cache-control")).toBe("no-store");
        const html = await page.text();
        expect(html).toContain("new EventSource(\"./__avro-docs/events\")");
        expect(html.indexOf("EventSource")).toBeLessThan(html.indexOf("</body>"));

        const script = await get("assets/app.js");
        expect(script.headers.get("content-type")).toBe("text/javascript; charset=utf-8");
        expect(await script.text()).toBe("console.log(1);");
    });

    it("serves the list and the schema files without writing anything", async () => {
        await start();
        const before = filesIn(root);

        const list = await get("schema-index.json");
        expect(list.headers.get("content-type")).toBe("application/json; charset=utf-8");
        expect((await list.json()).schemas).toHaveLength(3);

        const file = await get("avro/planets/Planet.avsc");
        expect(file.headers.get("content-type")).toBe("application/json; charset=utf-8");
        expect(file.headers.get("cache-control")).toBe("no-store");
        expect(await file.text()).toBe(record("Planet"));
        expect(filesIn(root)).toEqual(before);
    });

    it("answers 404 for anything else, including paths that step out of the schema folder", async () => {
        write(path.join(root, "secret.avsc"), "secret");
        write(path.join(schemas, "node_modules", "Comet.avsc"), record("Comet"));
        await start();
        const { port } = new URL(server!.url);
        // fetch tidies ".." away before sending, so these go as written.
        const status = (file: string) => new Promise<number | undefined>((resolve, reject) => {
            request({ host: "127.0.0.1", port, path: file }, response => {
                response.resume();
                resolve(response.statusCode);
            }).on("error", reject).end();
        });

        for (const file of [
            "/avro/../secret.avsc",
            "/avro/%2e%2e/secret.avsc",
            "/avro/..%2fsecret.avsc",
            "/avro/%2E%2E%5Csecret.avsc",
            `/avro/${encodeURIComponent(path.join(root, "secret.avsc"))}`,
            "/../secret.avsc",
            "/%2e%2e/secret.avsc",
            "/avro/notes.txt",
            "/avro/node_modules/Comet.avsc",
            "/avro/Nope.avsc",
            "/nothing",
            "/assets",
            "/%",
        ]) {
            expect(await status(file), file).toBe(404);
        }
        expect(await status("/avro/Phase.avsc")).toBe(200);
    });

    it("allows only GET and HEAD", async () => {
        await start();

        const head = await get("schema-index.json", { method: "HEAD" });
        expect(head.status).toBe(200);
        expect(await head.text()).toBe("");

        const post = await get("schema-index.json", { method: "POST" });
        expect(post.status).toBe(405);
        expect(post.headers.get("allow")).toBe("GET, HEAD");
    });

    /** A request with the Host header written as given, or left out: fetch does not allow either. */
    const askAs = (host: string | undefined, file = "/schema-index.json") =>
        new Promise<{ status: number | undefined; body: string }>((resolve, reject) => {
            const options = {
                host: "127.0.0.1",
                port: new URL(server!.url).port,
                path: file,
                setHost: false,
                headers: host === undefined ? {} : { Host: host },
            };
            request(options, response => {
                let body = "";
                response.on("data", chunk => body += chunk);
                response.on("end", () => resolve({ status: response.statusCode, body }));
            }).on("error", reject).end();
        });

    it("answers only requests addressed to this machine when it listens on loopback", async () => {
        await start();

        const paths = ["/", "/schema-index.json", "/avro/Phase.avsc", "/assets/app.js", "/__avro-docs/events", "/nothing"];
        for (const file of paths) {
            expect(await askAs("sky.example.com", file), file)
                .toEqual({ status: 403, body: "Forbidden: this preview only answers to localhost\n" });
        }
        for (const host of [undefined, "", "localhost.example.com", "127.0.0.1.example.com", "notlocalhost:80", "[::2]"]) {
            expect((await askAs(host)).status, String(host)).toBe(403);
        }
        for (const host of ["localhost", "LocalHost:4173", "sky.localhost:1", "127.0.0.1:4173", "[::1]", "[::1]:4173"]) {
            expect((await askAs(host)).status, host).toBe(200);
        }
    });

    it("answers any name when it was told to listen beyond loopback", async () => {
        await start("0.0.0.0");

        expect((await askAs("sky.example.com")).status).toBe(200);
    });

    it("reads the folder again for every request, and tells open pages about a change", async () => {
        await start();
        const events = (await get("__avro-docs/events")).body!.getReader();
        const nextEvent = async () => new TextDecoder().decode((await events.read()).value);
        expect(await nextEvent()).toBe("retry: 1000\n\n");

        write(path.join(schemas, "Comet.avsc"), record("Comet", [{ name: "tail", type: "Tail" }]));

        expect(await nextEvent()).toBe("data: reload\n\n");
        expect((await (await get("schema-index.json")).json()).schemas).toHaveLength(4);
        expect(warnings).toEqual(["Warning: Comet.avsc is not self-contained: it uses but does not define com.example.sky.Tail"]);
        await events.cancel();
    });

    it("prints the warnings when it starts", async () => {
        write(path.join(schemas, "Broken.avsc"), "{ not json");

        await start();

        expect(warnings).toHaveLength(1);
        expect(warnings[0]).toMatch(/^Warning: Skipping Broken\.avsc: not valid JSON/);
    });

    it("fails when the port is taken or the schema folder is missing", async () => {
        const { url } = await start();
        const { port } = new URL(url);

        expect(await run("serve", "-s", schemas, "-p", port, "--host", "127.0.0.1")).toBe(1);
        expect(await run("serve", "-s", path.join(root, "nowhere"))).toBe(1);

        expect(stderr).toEqual([
            `Error: Port ${port} is already in use. Choose another with --port.`,
            `Error: The schema folder ${path.join(root, "nowhere")} does not exist.`,
        ]);
    });
});
