import { StarFilled, StarOutlined } from "@ant-design/icons";
import { Button } from "antd";
import type { JSX } from "react";
import { SavedPage, toggleFavorite, useIsFavorite } from "../storage/savedPages";

/** The star beside a type's name. */
const FavoriteButton = ({ page, name }: { page: SavedPage; name: string }): JSX.Element => {
    const isFavorite = useIsFavorite(page);
    const label = isFavorite ? `Remove ${name} from favorites` : `Add ${name} to favorites`;

    return (
        <Button
            type="text"
            className={isFavorite ? "favorite-toggle is-favorite" : "favorite-toggle"}
            icon={isFavorite ? <StarFilled aria-hidden /> : <StarOutlined aria-hidden />}
            aria-pressed={isFavorite}
            aria-label={label}
            title={label}
            onClick={() => toggleFavorite(page)}
        />
    );
};

export default FavoriteButton;
