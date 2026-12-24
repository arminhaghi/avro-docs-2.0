# Avro Docs

Avro Docs turns a folder of [Apache Avro](https://avro.apache.org/) schema files (`.avsc`) into a browsable documentation website.

- Search every schema by name or namespace.
- See each record's fields with their types, defaults and documentation. Long descriptions and defaults are collapsed until you ask for more.
- Expand nested records in place, or follow a link to a nested type's own page.
- Write `doc` attributes in [Markdown](https://commonmark.org/help/); they are rendered as formatted text.
- View any type as JSON and copy it. A nested type is copied as a self-contained schema.
- Mark favorites, put them in your own order, and see recently viewed types on the home page. Both are kept in your browser.

The result is a static site with no backend, so it can be hosted anywhere.

**[Live demo](https://arminhaghi.github.io/avro-docs/)**

![The Title sample schema, with an enum and a nested record expanded](docs/screenshot.png)

Inspired by [avrodoc](https://github.com/ept/avrodoc).

## Quick start

You need [Node.js](https://nodejs.org/) 24 (22.18 or newer also works). Nothing else is installed: the package contains the finished site and one command with no dependencies.

Build a site from a folder of `.avsc` files:

```bash
npx avro-docs build --schemas ./schemas --out ./site
```

`./site` now holds the complete website. Copy it to any static host (see [Deploying](#deploying)).

Preview while you edit your schemas:

```bash
npx avro-docs serve --schemas ./schemas
```

This serves the site at http://localhost:4173 and reloads the page when a schema file is added, changed or removed. Nothing is written to disk. It is a preview for your own machine, not a production server.

Give the site its own name, a link back to the repository the schemas come from, and a label for the version being documented:

```bash
npx avro-docs build --schemas ./schemas --out ./site --title "Observatory Schemas" --repo-url https://example.com/observatory/schemas --release 1.4.2
```

### As a dev dependency

```bash
npm install --save-dev avro-docs
```

```json
{
  "scripts": {
    "docs:build": "avro-docs build --schemas ./schemas --out ./site",
    "docs:serve": "avro-docs serve --schemas ./schemas"
  }
}
```

### Command reference

| Command | What it does |
| --- | --- |
| `avro-docs build --schemas <folder> --out <folder>` | Writes the site to the output folder |
| `avro-docs serve --schemas <folder>` | Serves the site locally with live reload |
| `avro-docs --help` | Shows the usage |
| `avro-docs --version` | Shows the version |

| Option | Short | Applies to | Meaning |
| --- | --- | --- | --- |
| `--schemas <folder>` | `-s` | `build`, `serve` | The folder that holds your `.avsc` files. Required. |
| `--out <folder>` | `-o` | `build` | Where the site is written. Required. |
| `--title <text>` | | `build`, `serve` | The site's name, shown in the header, on the home page and in the browser tab. Default `Avro Docs`. At most 80 characters. |
| `--repo-url <url>` | | `build`, `serve` | Adds a "Schema repository" link to the footer. Must be an `http` or `https` URL with no user name or password in it. |
| `--release <text>` | | `build`, `serve` | A label for the version of the schemas, such as `1.4.2` or a git tag, shown in the footer as "Release 1.4.2". Any text of at most 40 characters; it is not read from git or anywhere else. |
| `--strict` | | `build` | Exit with code 1 if there are warnings. The site is still written. |
| `--port <number>` | `-p` | `serve` | Port to listen on. Default 4173. |
| `--host <name>` | | `serve` | Host name or address to listen on. Default `localhost`, which answers only requests made to this machine by a localhost name; another value, such as `0.0.0.0`, opens the preview to other machines. |

`--title`, `--repo-url` and `--release` are optional, and an empty value counts as not given. A site with its own title keeps a small "Built with Avro Docs" credit in the footer. `--version` is the version of Avro Docs itself, not of your schemas.

The output folder is created if it does not exist. To protect against a mistyped path, `build` refuses to write into a folder that already has files in it, unless that folder is the output of an earlier build. On a rebuild the previous schemas and app files are replaced, and other files you added to the folder, such as `CNAME`, are kept.

Exit codes:

| Code | Meaning |
| --- | --- |
| 0 | The site was built. Warnings about individual schema files do not change this. |
| 1 | The build failed, for example because the schema folder does not exist, or `--strict` was given and there were warnings. |
| 2 | The command line was wrong: an unknown command or option, a required option is missing, or a value is not accepted, such as a `--repo-url` that is not an `http` or `https` URL. |

## Your schemas

Put your `.avsc` files anywhere under the schema folder. Sub-folders are fine, and the folder layout does not need to match the namespaces. Folders named `node_modules`, folders whose name starts with a dot and linked folders are skipped.

- **One top-level named type per file.** The top-level type must be a record, enum or fixed with a `name`. A `namespace` is optional; types without one are grouped under "(no namespace)" in the search box.
- **Only top-level types appear in search.** Types defined inside another schema are reached through links on the parent's page. They can still be marked as favorites, and they appear under recently viewed.
- **Each file must be self-contained**, as the Avro specification requires: every named type is defined in the file before it is used by name. There is no linking between files. If you write Avro IDL with imports, generate `.avsc` files from it and use those.

Avro Docs displays schemas; it does not validate them. It reports only what stops a file from being shown properly, as warnings in the terminal:

- A file that is not valid JSON, or whose top level is not a named type, is skipped.
- A file that uses a type name it never defines is still listed, and that name is shown as plain text.
- If two files define the same full name, the first one by file path is used.

A schema folder with no `.avsc` files in it also gives a warning, and a site with an empty list. Use `--strict` to make a build fail on warnings, for example in CI.

## Deploying

`avro-docs build` writes a self-contained static site. Copy the contents of the output folder to any static host, such as nginx, Amazon S3 or GitHub Pages.

- The site uses relative URLs and hash-based routing (`/#/com.example.movies.titles.Title`), so it works at the root of a domain or under any sub-path, with no rewrite rules.
- It must be served over HTTP. Opening `index.html` straight from disk does not work, because browsers block the requests that load the schema files.
- The output holds the app, a copy of your schema files under `avro/`, and `schema-index.json`, which the app loads when it starts: the list of schemas, with the title, repository link and release label if you set them.

### GitHub Pages

This workflow publishes the schemas in `./schemas` on every push to `main`. Save it as `.github/workflows/schema-docs.yml` in the repository that holds your schemas:

```yaml
name: Publish schema docs

on:
  push:
    branches: [main]

permissions:
  contents: read

concurrency:
  group: pages
  cancel-in-progress: false

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: 24
      - run: >
          npx --yes avro-docs build --schemas ./schemas --out ./site
          --title "Observatory Schemas"
          --repo-url "$GITHUB_SERVER_URL/$GITHUB_REPOSITORY"
      - uses: actions/upload-pages-artifact@v5
        with:
          path: site

  deploy:
    needs: build
    runs-on: ubuntu-latest
    permissions:
      pages: write
      id-token: write
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - id: deployment
        uses: actions/deploy-pages@v5
```

Change two repository settings once:

1. Under **Settings > Pages**, set **Source** to **GitHub Actions**.
2. Under **Settings > Environments > github-pages**, make sure `main` is allowed as a deployment branch.

To show which version of the schemas the site documents, publish from version tags instead: change the trigger to `tags: ["v*"]`, add `--release "$GITHUB_REF_NAME"` to the build step, and allow that tag pattern under **Settings > Environments > github-pages**.

If Avro Docs is a dev dependency of the repository, replace the `npx` step with `npm ci` and `npm run docs:build`, so the workflow uses the version in your lockfile.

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

## Working on Avro Docs itself

```bash
git clone https://github.com/arminhaghi/avro-docs.git
cd avro-docs
npm install
npm start
```

`npm start` opens the app at http://localhost:5173 with the sample schemas from `samples/`, and reloads when the app's source or a sample changes. The 17 samples model a fictional film and television database (titles, people, ratings, lists, awards and film preservation); `samples/com/example/movies/titles/Title.avsc` shows most of the supported features on one page, and `samples/com/example/movies/preservation/RestorationProject.avsc` shows long, Markdown-heavy documentation. They are the content of the live demo and are not part of the published package.

| Command | What it does |
| --- | --- |
| `npm start` | Starts the development server with the sample schemas |
| `npm run build` | Builds the package into `dist/` (the prebuilt app and the command), then uses the command to build the demo site from `samples/` into `build/`, with a title and a repository link |
| `npm run preview` | Serves the demo with the built command, at http://localhost:4173. Run `npm run build` first. |
| `npm test` | Runs the unit tests, and checks the sample schemas with a real Avro parser |
| `npm run lint` | Checks the source with ESLint |
| `npm run typecheck` | Checks the types with TypeScript |
| `npm run check-pack` | Checks that the package holds only what it should, after a build |

How the pieces fit:

- `src/` is the app, written in TypeScript with React and [Ant Design](https://ant.design/) and built with [Vite](https://vite.dev/) into `dist/app/`. It loads `schema-index.json` when it starts, and each schema file when its page is opened.
- `bin/` is the command. It is bundled, together with the code in `src/schema/` that builds the schema list, into the single file `dist/cli.js`.
- Tests run with [Vitest](https://vitest.dev/). Pull requests are checked by `.github/workflows/ci.yml`, which runs lint, type-check, tests, a build and the package check. `.github/workflows/deploy.yml` publishes the demo to GitHub Pages on every push to `main`.
- Releases go to npm from `.github/workflows/publish.yml`. Set the new version in `package.json`, merge that to `main`, then publish a GitHub release whose tag is the version with a `v` in front, such as `v3.0.1`. The workflow runs the same checks as a pull request and publishes the package; it stops if the tag and the version differ.

## Contributing

Issues and pull requests are welcome.

## License

[MIT](LICENSE.TXT)
