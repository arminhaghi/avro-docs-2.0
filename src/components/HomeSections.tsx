/** The lists under the home page's search box: favorites and recently viewed pages. */
import { ArrowDownOutlined, ArrowUpOutlined, CloseOutlined, StarFilled } from "@ant-design/icons";
import { useLayoutEffect, useRef, useState, type JSX, type ReactNode, type Ref } from "react";
import { Link } from "react-router";
import { useSchemaIndex } from "../context/data";
import { resolveName } from "../schema/names";
import { NO_NAMESPACE_LABEL } from "../schema/schemaIndex";
import {
    clearRecents,
    isListed,
    moveFavorite,
    removeFavorite,
    removeRecent,
    SavedPage,
    savedPagePath,
    useFavorites,
    useRecents,
} from "../storage/savedPages";

const shortName = (page: SavedPage): string => resolveName(page.fullName, undefined, "").name;

interface CardProps {
    page: SavedPage;
    ref?: Ref<HTMLLIElement>;
    /** The card's buttons. They sit beside the link, so that pressing one never navigates. */
    children?: ReactNode;
}

const SavedCard = ({ page, ref, children }: CardProps): JSX.Element => {
    const index = useSchemaIndex();
    const { fullName, source, kind } = page;
    return (
        <li className="saved-card" ref={ref}>
            {/* The title gives a cut off name in full, and names the file of a type that has none of its own. */}
            <Link
                className="saved-link"
                to={savedPagePath(page, index)}
                title={index.has(fullName) ? fullName : `${fullName}, defined in ${source}`}
            >
                <span className="saved-name">{shortName(page)}</span>{" "}
                <span className="saved-namespace">{resolveName(fullName, undefined, "").namespace || NO_NAMESPACE_LABEL}</span>{" "}
                <span className="saved-kind">{kind}</span>
            </Link>
            {children}
        </li>
    );
};

type CardAction = "up" | "down" | "remove";

/**
 * Keeps the keyboard's place in a list of cards: after a change that removes or disables the
 * focused button, focus is put on the button asked for.
 */
function useCardFocus() {
    const cardsRef = useRef(new Map<string, HTMLLIElement>());
    const nextFocusRef = useRef<{ fullName: string; action: CardAction }>(null);

    // Runs after the list has changed, when the buttons are in their new places and states.
    useLayoutEffect(() => {
        if (!nextFocusRef.current) {
            return;
        }
        const { fullName, action } = nextFocusRef.current;
        nextFocusRef.current = null;
        // A card that has reached an end of the list only has its other move button left.
        [action, action === "up" ? "down" : "up"]
            .map(name => cardsRef.current.get(fullName)?.querySelector<HTMLButtonElement>(`button[data-action="${name}"]`))
            .find(button => button && !button.disabled)
            ?.focus();
    });

    return {
        cardRef: (page: SavedPage) => (card: HTMLLIElement | null) => {
            if (card) {
                cardsRef.current.set(page.fullName, card);
            }
            return () => {
                cardsRef.current.delete(page.fullName);
            };
        },
        focusNext: (page: SavedPage | undefined, action: CardAction) => {
            nextFocusRef.current = page ? { fullName: page.fullName, action } : null;
        },
    };
}

export const Favorites = (): JSX.Element | null => {
    const index = useSchemaIndex();
    const favorites = useFavorites(index);
    const { cardRef, focusNext } = useCardFocus();
    const [announcement, setAnnouncement] = useState("");

    const move = (page: SavedPage, from: number, step: -1 | 1) => {
        focusNext(page, step < 0 ? "up" : "down");
        setAnnouncement(`${shortName(page)} moved to position ${from + step + 1} of ${favorites.length}`);
        moveFavorite(page, step, isListed(index));
    };

    const remove = (page: SavedPage, from: number) => {
        // The button goes away with its card, so focus moves on to a neighbor's.
        focusNext(favorites[from + 1] ?? favorites[from - 1], "remove");
        setAnnouncement("");
        removeFavorite(page);
    };

    if (!favorites.length) {
        return null;
    }
    return (
        <section className="home-section" aria-labelledby="favorites-heading">
            <div className="home-section-head">
                <h2 id="favorites-heading">Favorites</h2>
            </div>
            <ul className="saved-list">
                {favorites.map((page, position) => {
                    const name = shortName(page);
                    return (
                        <SavedCard key={page.fullName} page={page} ref={cardRef(page)}>
                            <button
                                type="button"
                                className="saved-action"
                                data-action="up"
                                aria-label={`Move ${name} up`}
                                title="Move up"
                                disabled={position === 0}
                                onClick={() => move(page, position, -1)}
                            >
                                <ArrowUpOutlined aria-hidden />
                            </button>
                            <button
                                type="button"
                                className="saved-action"
                                data-action="down"
                                aria-label={`Move ${name} down`}
                                title="Move down"
                                disabled={position === favorites.length - 1}
                                onClick={() => move(page, position, 1)}
                            >
                                <ArrowDownOutlined aria-hidden />
                            </button>
                            <button
                                type="button"
                                className="saved-action saved-star"
                                data-action="remove"
                                aria-label={`Remove ${name} from favorites`}
                                title="Remove from favorites"
                                onClick={() => remove(page, position)}
                            >
                                <StarFilled aria-hidden />
                            </button>
                        </SavedCard>
                    );
                })}
            </ul>
            <p className="visually-hidden" role="status">{announcement}</p>
        </section>
    );
};

export const RecentlyViewed = (): JSX.Element => {
    const index = useSchemaIndex();
    const recents = useRecents(index);
    const favorites = new Set(useFavorites(index).map(page => page.fullName));
    // Favorites are listed above already.
    const shown = recents.filter(page => !favorites.has(page.fullName));
    const { cardRef, focusNext } = useCardFocus();
    const [announcement, setAnnouncement] = useState("");

    const remove = (page: SavedPage, from: number) => {
        focusNext(shown[from + 1] ?? shown[from - 1], "remove");
        setAnnouncement(`${shortName(page)} removed from recently viewed`);
        removeRecent(page);
    };

    const clear = () => {
        setAnnouncement("");
        clearRecents();
    };

    return (
        <>
            {shown.length > 0 && (
                <section className="home-section" aria-labelledby="recent-heading">
                    <div className="home-section-head">
                        <h2 id="recent-heading">Recently viewed</h2>
                        <button type="button" className="home-clear" aria-label="Clear recently viewed" onClick={clear}>
                            Clear
                        </button>
                    </div>
                    <ul className="saved-list">
                        {shown.map((page, position) => (
                            <SavedCard key={page.fullName} page={page} ref={cardRef(page)}>
                                <button
                                    type="button"
                                    className="saved-action"
                                    data-action="remove"
                                    aria-label={`Remove ${shortName(page)} from recently viewed`}
                                    title="Remove from recently viewed"
                                    onClick={() => remove(page, position)}
                                >
                                    <CloseOutlined aria-hidden />
                                </button>
                            </SavedCard>
                        ))}
                    </ul>
                </section>
            )}
            {/* Outside the section, so that removing the last card is still announced. */}
            <p className="visually-hidden" role="status">{announcement}</p>
        </>
    );
};
