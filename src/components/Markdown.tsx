import type { JSX } from "react";
import ReactMarkdown, { type Components } from "react-markdown";

// Defined once: components that were new on every render would have their elements replaced on every render.
const components: Components = {
    a: ({ href, title, children }) => (
        <a className="doc-link" href={href} title={title} target="_blank" rel="noopener noreferrer">{children}</a>
    ),
    // A page's own heading is an h2, the name of its type, so headings inside documentation start below it.
    h1: "h3",
    h2: "h4",
    h3: "h5",
    h4: "h6",
    h5: "h6",
    h6: "h6",
};

/** A schema's `doc` text. Its links open in a new tab, which gets no access to this one. */
const Markdown = ({ text }: { text: string }): JSX.Element => (
    <div className="markdown">
        <ReactMarkdown components={components}>{text}</ReactMarkdown>
    </div>
);

export default Markdown;
