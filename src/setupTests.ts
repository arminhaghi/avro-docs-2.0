// Adds matchers for asserting on DOM nodes, such as expect(element).toBeInTheDocument().
import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

afterEach(cleanup);

// The tests of the command run in Node, which has no window to fill in.
if (typeof window !== "undefined") {
    // jsdom has no matchMedia, which antd's Table needs.
    window.matchMedia = window.matchMedia || ((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => undefined,
        removeListener: () => undefined,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        dispatchEvent: () => false,
    }));

    // jsdom cannot style pseudo-elements and says so loudly when antd asks; ask about the element only.
    const computedStyle = window.getComputedStyle.bind(window);
    window.getComputedStyle = element => computedStyle(element);

    // Nor ResizeObserver, which the Table uses when it can scroll sideways.
    window.ResizeObserver = window.ResizeObserver || class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
    };
}
