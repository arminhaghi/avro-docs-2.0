import { Layout } from "antd";
import type { JSX } from "react";
import { useSiteInfo } from "../context/data";
import SiteDetails, { hasSiteDetails } from "./SiteDetails";

const AppFooter = (): JSX.Element | null => {
    const { Footer } = Layout;
    const site = useSiteInfo();

    // As on the home page, a site with nothing of its own to say has no footer.
    if (!hasSiteDetails(site)) {
        return null;
    }
    return (
        <Footer className="app-footer">
            <SiteDetails />
        </Footer>
    );
};

export default AppFooter;
