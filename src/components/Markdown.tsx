import type { JSX } from "react";
import ReactMarkdown from "react-markdown";

/** A schema's `doc` text. Its links open in a new tab, which gets no access to this one. */
const Markdown = ({ text }: { text: string }): JSX.Element => (
    <ReactMarkdown
        components={{
            a: ({ href, title, children }) => (
                <a className="doc-link" href={href} title={title} target="_blank" rel="noopener noreferrer">{children}</a>
            ),
        }}
    >
        {text}
    </ReactMarkdown>
);

export default Markdown;
