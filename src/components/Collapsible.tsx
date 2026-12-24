import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type JSX, type ReactNode } from "react";
import { measure } from "./measure";

interface PropsType {
    /** How many lines of text are shown before the rest is hidden. */
    lines: number;
    className?: string;
    /** The content, or a function of whether it is expanded for content that then reads differently. */
    children: ReactNode | ((expanded: boolean) => ReactNode);
}

/** What Tab can reach in documentation. A code block is one of them when it scrolls. */
const FOCUSABLE = "a[href], button, pre";

/** Content that is cut to a number of lines when it is longer, with a button that shows the rest. */
const Collapsible = ({ lines, className, children }: PropsType): JSX.Element => {
    const id = useId();
    const clipRef = useRef<HTMLDivElement>(null);
    const contentRef = useRef<HTMLDivElement>(null);
    const buttonRef = useRef<HTMLButtonElement>(null);
    const collapsingRef = useRef(false);
    const [expanded, setExpanded] = useState(false);
    const [clipped, setClipped] = useState(false);

    useLayoutEffect(() => {
        const clip = clipRef.current!;
        const content = contentRef.current!;
        const update = () => {
            // Only the collapsed box says whether the content is too long for it.
            if (!expanded) {
                setClipped(measure.isCutOff(content, clip));
            }
            // What is hidden cannot be reached by Tab either.
            content.querySelectorAll(FOCUSABLE).forEach(element => {
                if (!expanded && measure.isCutOff(element, clip)) {
                    element.setAttribute("tabindex", "-1");
                } else {
                    element.removeAttribute("tabindex");
                }
            });
        };
        update();

        if (collapsingRef.current) {
            collapsingRef.current = false;
            // A tall block that closes would otherwise leave the reader far below it.
            buttonRef.current?.scrollIntoView?.({ block: "nearest" });
        }

        // The content changes size when the width does, which can change what fits.
        const observer = new ResizeObserver(update);
        observer.observe(content);
        return () => observer.disconnect();
    });

    const toggle = () => {
        collapsingRef.current = expanded;
        setExpanded(!expanded);
    };

    const classes = ["collapsible", className, clipped && "is-clipped", expanded && "is-expanded"];
    return (
        <div className={classes.filter(Boolean).join(" ")}>
            <div id={id} ref={clipRef} className="collapsible-clip" style={{ "--lines": lines } as CSSProperties}>
                <div ref={contentRef} className="collapsible-content">
                    {typeof children === "function" ? children(expanded) : children}
                </div>
            </div>
            {(clipped || expanded) && (
                <button
                    ref={buttonRef}
                    type="button"
                    className="collapsible-toggle"
                    aria-expanded={expanded}
                    aria-controls={id}
                    onClick={toggle}
                >
                    {expanded ? "Show less" : "Show more"}
                </button>
            )}
        </div>
    );
};

export default Collapsible;
