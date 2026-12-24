import type { JSX } from "react";
import { Link } from "react-router";
import { useTabTitle } from "../context/data";
import ErrorMessage from "./ErrorMessage";

/** A schema page that cannot be shown: says why, in the tab too, and leads back home. */
const SchemaError = ({ message, detail }: { message: string; detail?: string }): JSX.Element => {
    useTabTitle(message);

    return (
        <ErrorMessage message={message} detail={detail}>
            <Link to="/">Back to home</Link>
        </ErrorMessage>
    );
};

export default SchemaError;
