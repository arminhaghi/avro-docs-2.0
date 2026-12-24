import { createContext, useContext } from "react";
import { createSchemaIndex, IndexEntry, SchemaIndex } from "../schema/schemaIndex";
import entries from "../schema-index.json";

/** The index is compiled into the app; tests provide their own through the context. */
export const SchemaIndexContext = createContext<SchemaIndex>(createSchemaIndex(entries as IndexEntry[]));

export function useSchemaIndex(): SchemaIndex {
    return useContext(SchemaIndexContext);
}
