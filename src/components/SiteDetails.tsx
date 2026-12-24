import type { JSX } from "react";
import { useSiteInfo } from "../context/data";
import { DEFAULT_TITLE, SiteInfo } from "../schema/siteInfo";

const PROJECT_URL = "https://github.com/arminhaghi/avro-docs";

const newTab = { target: "_blank", rel: "noopener noreferrer" };

const hasOwnTitle = ({ title }: SiteInfo): boolean => title !== undefined && title !== DEFAULT_TITLE;

/** Whether the site says more about itself than a default one does. */
export const hasSiteDetails = (site: SiteInfo): boolean => hasOwnTitle(site) || !!site.release || !!site.repoUrl;

/** The footer line: the release of the schemas, their repository, and what made the site. */
const SiteDetails = (): JSX.Element => {
    const site = useSiteInfo();

    return (
        <div className="site-details">
            {site.release && <span>Release {site.release}</span>}
            {site.repoUrl && <span><a href={site.repoUrl} {...newTab}>Schema repository</a></span>}
            <span>
                {/* Under its own name a site still says what built it. */}
                {hasOwnTitle(site) ? <>Built with <a href={PROJECT_URL} {...newTab}>Avro Docs</a></> : DEFAULT_TITLE}
            </span>
        </div>
    );
};

export default SiteDetails;
