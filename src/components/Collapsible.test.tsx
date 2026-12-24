import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Collapsible from "./Collapsible";
import { measure } from "./measure";

/** jsdom has no layout. Here an element reaches below its box when its text or an attribute says so. */
let tooLong = true;
const isCutOff = (element: Element) =>
    element.classList.contains("collapsible-content") ? tooLong : element.hasAttribute("data-below");

/** Says that the observed content has changed size. */
let resize: () => void = () => undefined;
const realResizeObserver = window.ResizeObserver;

beforeEach(() => {
    tooLong = true;
    vi.spyOn(measure, "isCutOff").mockImplementation(isCutOff);
    window.ResizeObserver = class {
        constructor(callback: ResizeObserverCallback) {
            resize = () => act(() => callback([], this));
        }
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
    };
});

afterEach(() => {
    vi.restoreAllMocks();
    window.ResizeObserver = realResizeObserver;
});

const button = () => screen.queryByRole("button");

describe("Collapsible", () => {
    it("has no control when the content fits", () => {
        tooLong = false;
        render(<Collapsible lines={3}>Short.</Collapsible>);

        expect(screen.getByText("Short.")).toBeInTheDocument();
        expect(button()).not.toBeInTheDocument();
        expect(document.querySelector(".is-clipped")).toBeNull();
    });

    it("shows and hides the rest with a button that says which it will do", () => {
        render(<Collapsible lines={3}>Long.</Collapsible>);
        const toggle = screen.getByRole("button", { name: "Show more" });
        const clip = document.getElementById(toggle.getAttribute("aria-controls")!)!;
        expect(toggle).toHaveAttribute("aria-expanded", "false");
        expect(toggle).toHaveAttribute("type", "button");
        expect(clip).toHaveTextContent("Long.");
        expect(clip.style.getPropertyValue("--lines")).toBe("3");
        expect(clip.parentElement).toHaveClass("is-clipped");

        fireEvent.click(toggle);

        expect(toggle).toHaveAccessibleName("Show less");
        expect(toggle).toHaveAttribute("aria-expanded", "true");
        expect(clip.parentElement).toHaveClass("is-expanded");

        fireEvent.click(toggle);

        expect(toggle).toHaveAccessibleName("Show more");
        expect(toggle).toHaveAttribute("aria-expanded", "false");
        expect(clip.parentElement).not.toHaveClass("is-expanded");
    });

    it("keeps the button in view after closing", () => {
        const scrollIntoView = vi.fn();
        render(<Collapsible lines={3}>Long.</Collapsible>);
        const toggle = screen.getByRole("button");
        toggle.scrollIntoView = scrollIntoView;

        fireEvent.click(toggle);
        expect(scrollIntoView).not.toHaveBeenCalled();
        fireEvent.click(toggle);

        expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest" });
    });

    it("keeps what is hidden out of the Tab order until it is shown", () => {
        render(
            <Collapsible lines={3}>
                <a href="#above">above</a>
                <a href="#below" data-below="">below</a>
                <pre data-below="">code</pre>
            </Collapsible>,
        );
        const below = screen.getByRole("link", { name: "below" });
        expect(screen.getByRole("link", { name: "above" })).not.toHaveAttribute("tabindex");
        expect(below).toHaveAttribute("tabindex", "-1");
        expect(screen.getByText("code")).toHaveAttribute("tabindex", "-1");

        fireEvent.click(screen.getByRole("button"));

        expect(below).not.toHaveAttribute("tabindex");
        expect(screen.getByText("code")).not.toHaveAttribute("tabindex");

        fireEvent.click(screen.getByRole("button"));

        expect(below).toHaveAttribute("tabindex", "-1");
    });

    it("measures again when the content changes size, but keeps the button while expanded", () => {
        tooLong = false;
        render(<Collapsible lines={3}>Text.</Collapsible>);
        expect(button()).not.toBeInTheDocument();

        tooLong = true;
        resize();
        fireEvent.click(screen.getByRole("button", { name: "Show more" }));

        // Everything now fits the box, which has no limit: that is no reason to take the button away.
        tooLong = false;
        resize();
        expect(button()).toHaveAccessibleName("Show less");

        fireEvent.click(screen.getByRole("button"));
        expect(button()).not.toBeInTheDocument();
    });

    it("lets its content read differently when expanded", () => {
        render(<Collapsible lines={3}>{(expanded: boolean) => expanded ? "laid out" : "compact"}</Collapsible>);
        expect(screen.getByText("compact")).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button"));

        expect(screen.getByText("laid out")).toBeInTheDocument();
    });
});
