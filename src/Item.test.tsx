import { act, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, RouteComponentProps } from "react-router-dom";
import Item from "./Item";
import ErrorBoundary from "./components/ErrorBoundary";
import { SchemaIndexContext } from "./context/data";
import { createSchemaIndex, IndexEntry } from "./schema/schemaIndex";

const entry = (name: string): IndexEntry => (
    { fullName: `com.example.${name}`, namespace: "com.example", name, type: "record", path: `files/${name}.avsc` }
);

const schema = (name: string, fieldName: string) => ({
    type: "record",
    name,
    namespace: "com.example",
    fields: [{ name: fieldName, type: { type: "fixed", name: `${name}Hash`, size: 8 } }],
});

interface Reply {
    ok: boolean;
    json: () => Promise<unknown>;
}

const found = (body: unknown): Reply => ({ ok: true, json: () => Promise.resolve(body) });
const missing: Reply = { ok: false, json: () => Promise.reject(new Error("no body")) };

/** A fetch stand-in whose requests are answered by the test, in any order. */
let requests: { url: string; reply: (reply: Reply) => Promise<void> }[] = [];
const realFetch = window.fetch;
const realConsoleError = console.error;

beforeEach(() => {
    requests = [];
    window.fetch = ((url: string) => new Promise<Reply>(resolve => {
        requests.push({
            url,
            reply: async (reply) => {
                await act(async () => {
                    resolve(reply);
                });
            },
        });
    })) as unknown as typeof window.fetch;
});

afterEach(() => {
    window.fetch = realFetch;
    console.error = realConsoleError;
});

const open = (path: string) => {
    let history!: RouteComponentProps["history"];
    render(
        <SchemaIndexContext.Provider value={createSchemaIndex(["A", "B", "C"].map(entry))}>
            <MemoryRouter initialEntries={[path]}>
                <Route path="/:item" render={(props) => {
                    history = props.history;
                    return <Item />;
                }} />
            </MemoryRouter>
        </SchemaIndexContext.Provider>,
    );
    return (to: string) => act(() => history.push(to));
};

describe("Item", () => {
    it("loads the file named by the index", async () => {
        open("/com.example.A");
        expect(requests[0].url).toContain("/avro/files/A.avsc");

        await requests[0].reply(found(schema("A", "fieldOfA")));

        expect(screen.getByText("fieldOfA")).toBeInTheDocument();
    });

    it("drops the previous schema when navigating to a type that does not exist", async () => {
        const go = open("/com.example.A");
        await requests[0].reply(found(schema("A", "fieldOfA")));

        go("/com.example.Nope");

        expect(screen.queryByText("fieldOfA")).not.toBeInTheDocument();
        expect(screen.getByText("Schema not found!")).toBeInTheDocument();
    });

    it("treats a non-OK response as not found", async () => {
        const go = open("/com.example.A");
        await requests[0].reply(found(schema("A", "fieldOfA")));

        go("/com.example.B");
        expect(screen.queryByText("fieldOfA")).not.toBeInTheDocument();
        await requests[1].reply(missing);

        expect(screen.getByText("Schema not found!")).toBeInTheDocument();
    });

    it("reports content that cannot be parsed", async () => {
        console.error = () => undefined;
        open("/com.example.A");

        await requests[0].reply({ ok: true, json: () => Promise.reject(new SyntaxError("bad")) });

        expect(screen.getByText("Schema could not be loaded!")).toBeInTheDocument();
    });

    it("ignores a response that arrives after a newer one", async () => {
        const go = open("/com.example.A");
        go("/com.example.B");

        await requests[1].reply(found(schema("B", "fieldOfB")));
        await requests[0].reply(found(schema("A", "fieldOfA")));

        expect(screen.getByText("fieldOfB")).toBeInTheDocument();
        expect(screen.queryByText("fieldOfA")).not.toBeInTheDocument();
    });

    it("reloads when only the source parameter changes", async () => {
        const go = open("/com.example.AHash?source=com.example.A");
        await requests[0].reply(found(schema("A", "fieldOfA")));
        expect(screen.getByText("Size 8")).toBeInTheDocument();

        go("/com.example.AHash?source=com.example.B");
        await requests[1].reply(found(schema("B", "fieldOfB")));

        expect(screen.queryByText("Size 8")).not.toBeInTheDocument();
        expect(screen.getByText("com.example.AHash is not defined in files/B.avsc.")).toBeInTheDocument();
    });

    it("says when the source file is not in the index", () => {
        open("/com.example.AHash?source=com.example.Nope");

        expect(screen.getByText("Schema not found!")).toBeInTheDocument();
        expect(requests).toEqual([]);
    });
});

describe("ErrorBoundary", () => {
    it("shows a message instead of a blank page", () => {
        console.error = () => undefined;
        const Broken = (): JSX.Element => {
            throw new Error("boom");
        };

        render(<ErrorBoundary><Broken /></ErrorBoundary>);

        expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
    });
});
