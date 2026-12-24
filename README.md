# Avro Docs

Avro Docs turns a folder of [Apache Avro](https://avro.apache.org/) schema files (`.avsc`) into a browsable documentation website.

- Search every schema by name or namespace.
- See each record's fields with their types, defaults and documentation.
- Expand nested records in place, or follow a link to a nested type's own page.
- Write `doc` attributes in [Markdown](https://commonmark.org/help/); they are rendered as formatted text.

The result is a static site with no backend, so it can be hosted anywhere.

**[Live demo](https://arminhaghi.github.io/avro-docs/)**

![The Title sample schema, with an enum and a nested record expanded](docs/screenshot.png)

Inspired by [avrodoc](https://github.com/ept/avrodoc).

## Quick start

You need [Node.js](https://nodejs.org/) 24 (22.18 or newer also works).

```bash
git clone https://github.com/arminhaghi/avro-docs.git
cd avro-docs
npm install
```

1. Replace the sample schemas in `public/avro/` with your own (see [Adding your schemas](#adding-your-schemas)).
2. Run `npm start` to preview the site at http://localhost:5173.
3. Run `npm run build` to produce the finished site in the `build/` folder.

## Adding your schemas

Put your `.avsc` files anywhere under `public/avro/`. Sub-folders are fine, and the folder layout does not need to match the namespaces.

- **One top-level named type per file.** The top-level type must be a record, enum or fixed with a `name`. A `namespace` is optional; types without one are grouped under "(no namespace)" in the search box.
- **Only top-level types appear in search.** Types defined inside another schema are reached through links on the parent's page.
- **Each file must be self-contained**, as the Avro specification requires: every named type is defined in the file before it is used by name. There is no linking between files. If you write Avro IDL with imports, generate `.avsc` files from it and use those.

The list of schemas is generated when you run `npm start` or `npm run build`. A file that is not valid JSON, or whose top level is not a named type, is skipped with a warning in the terminal. A file that uses a type name it never defines is still listed, with a warning, and that name is shown as plain text. If two files define the same full name, the first one by file path is used. While `npm start` is running, adding, editing or removing a file updates the list and reloads the page.

The `public/avro/` folder ships with 16 sample schemas that model a fictional film and television database (titles, people, ratings, lists and awards). Delete them when you add your own. `com/example/movies/titles/Title.avsc` shows most of the supported features on one page.

## Deploying

`npm run build` writes a self-contained static site to `build/`. Copy the contents of that folder to any static host, such as nginx, Amazon S3 or GitHub Pages.

- The site uses relative URLs and hash-based routing (`/#/com.example.movies.titles.Title`), so it works at the root of a domain or under any sub-path, with no rewrite rules.
- It must be served over HTTP. Opening `build/index.html` straight from disk does not work, because browsers block the requests that load the schema files.

### GitHub Pages

The repository includes a workflow, `.github/workflows/deploy.yml`, that builds the site and publishes it to GitHub Pages on every push to `main`. It can also be started by hand from the Actions tab. To use it in your own fork, change two settings once:

1. Under **Settings > Pages**, set **Source** to **GitHub Actions**.
2. Under **Settings > Environments > github-pages**, make sure `main` is allowed as a deployment branch.

## What is supported

| Avro feature | Support |
| --- | --- |
| Records, enums and fixed types | Each gets its own page, including types nested at any depth |
| Primitive types | Shown with a short description on hover |
| Arrays and maps | Shown as `ARRAY<…>` and `MAP<…>`, nested to any depth |
| Unions | Every branch is shown, joined by "OR" |
| Logical types | Shown by their logical type name, such as `timestamp-millis` or `decimal(10, 2)`, with the underlying type on hover |
| Field defaults and enum defaults | Shown |
| `doc` attributes | Rendered as Markdown |
| Nested records | Expand in place through any mix of arrays, maps and nullable unions |
| Recursive types | Supported, including records that refer to each other |

Known limitations:

- Only `.avsc` files are read. Avro IDL (`.avdl`) and protocol (`.avpr`) files are not.
- `aliases` are accepted but not displayed.

## Development

| Command | What it does |
| --- | --- |
| `npm start` | Generates the schema list and starts a development server with live reload at http://localhost:5173 |
| `npm run build` | Generates the schema list and builds the production site into `build/` |
| `npm run preview` | Serves the built `build/` folder at http://localhost:4173 |
| `npm test` | Runs the unit tests, and checks the bundled sample schemas with a real Avro parser |
| `npm run lint` | Checks the source with ESLint |
| `npm run typecheck` | Checks the types with TypeScript |
| `npm run generate-list` | Regenerates the schema list only |

The app is written in TypeScript with React and [Ant Design](https://ant.design/), built with [Vite](https://vite.dev/) and tested with [Vitest](https://vitest.dev/). Pull requests are checked by `.github/workflows/ci.yml`, which runs lint, type-check, tests and a build.

## Contributing

Issues and pull requests are welcome.

## License

[MIT](LICENSE.TXT)
