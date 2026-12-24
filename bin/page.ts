/**
 * The app's page with the site's title in its <title> element, for the moment before the app runs
 * and for anything that only reads the HTML.
 */
export function withTitle(page: string, title: string | undefined): string {
    if (title === undefined) {
        return page;
    }
    const escaped = title.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    // Replaced through a function, so that a "$" in the title is taken as it is.
    return page.replace(/(<title>)[^<]*(<\/title>)/i, (_element, start: string, end: string) => `${start}${escaped}${end}`);
}
