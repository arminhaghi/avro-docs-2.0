# Avro Docs 2.0

Avro Docs 2.0 turns a folder of [Apache Avro](https://avro.apache.org/) schema files (`.avsc`) into a browsable documentation website.

- Search every schema by name or namespace.
- See each record's fields with their types, defaults and documentation.
- Expand nested records in place, or follow a link to a nested type's own page.
- Write `doc` attributes in [Markdown](https://commonmark.org/help/); they are rendered as formatted text.

The result is a static site with no backend, so it can be hosted anywhere.

**[Live demo](https://arminhaghi.github.io/avro-docs-2.0/)**

Inspired by [avrodoc](https://github.com/ept/avrodoc).

## Quick start

You need [Node.js](https://nodejs.org/) 18 or newer.

```bash
git clone https://github.com/arminhaghi/avro-docs-2.0.git
cd avro-docs-2.0
npm install
```

1. Replace the sample schemas in `public/avro/` with your own (see [Adding your schemas](#adding-your-schemas)).
2. Run `npm start` to preview the site at http://localhost:3000.
3. Run `npm run build` to produce the finished site in the `build/` folder.

## Adding your schemas

Put your `.avsc` files under `public/avro/`, following these rules:

- **The folder path must match the namespace.** Each dot in the namespace becomes a folder, and the file is named after the type. A schema that is in the wrong folder shows up in the search box but fails to load.
- **One top-level named type per file.** The top-level type must be a record, enum or fixed with a `name` and a `namespace`.
- **Only top-level types appear in search.** Types defined inside another schema are reached through links on the parent's page.

For example, the two sample schemas `com.example.Person` and `com.example.internal.User` are stored as:

```
public/avro/
└── com/
    └── example/
        ├── Person.avsc
        └── internal/
            └── User.avsc
```

The list of schemas is generated when you run `npm start` or `npm run build`. After adding, removing or renaming a file, restart `npm start` to pick up the change.

## Deploying

`npm run build` writes a self-contained static site to `build/`. Copy the contents of that folder to any static host, such as nginx, Amazon S3 or GitHub Pages.

- The site uses relative URLs and hash-based routing (`/#/com.example.Person`), so it works at the root of a domain or under any sub-path, with no rewrite rules.
- It must be served over HTTP. Opening `build/index.html` straight from disk does not work, because browsers block the requests that load the schema files.

To publish to GitHub Pages from your own fork, run:

```bash
npm run deploy
```

This builds the site and pushes it to the `gh-pages` branch of your `origin` remote.

## What is supported

| Avro feature | Support |
| --- | --- |
| Records, enums and fixed types | Each gets its own page |
| Primitive types | Shown with a short description on hover |
| Arrays and maps | Shown as `ARRAY<…>` and `MAP<…>` |
| Unions | Shown as alternatives joined by "OR" |
| Logical types | Shown by their logical type name |
| Field defaults and enum defaults | Shown |
| `doc` attributes | Rendered as Markdown |
| Recursive types | A record can refer to itself |

Known limitations:

- Only `.avsc` files are read. Avro IDL (`.avdl`) and protocol (`.avpr`) files are not.
- A union shows only its first two branches.
- A reference to a type defined in a different file is shown as plain text, not as a link.

## Development

| Command | What it does |
| --- | --- |
| `npm start` | Generates the schema list and starts a development server with live reload |
| `npm run build` | Generates the schema list and builds the production site into `build/` |
| `npm run lint` | Checks the source with ESLint |
| `npm run generate-list` | Regenerates the schema list only |
| `npm run deploy` | Builds and publishes to GitHub Pages |

The app is written in TypeScript with React and [Ant Design](https://ant.design/), and was bootstrapped with [Create React App](https://create-react-app.dev/).

## Contributing

Issues and pull requests are welcome.

## License

[MIT](LICENSE.TXT)
