/** What only a browser's layout can answer, kept apart so that tests, which have no layout, can answer instead. */
export const measure = {
    /** Whether `element` reaches below the bottom of the box that `clip` shows. */
    isCutOff: (element: Element, clip: Element): boolean =>
        element.getBoundingClientRect().bottom > clip.getBoundingClientRect().bottom + 1,
};
