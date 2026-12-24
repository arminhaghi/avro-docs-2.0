import { Layout } from "antd";
import type { JSX } from "react";
import logoMark from "./assets/logo-mark.svg";
import { Favorites, RecentlyViewed } from "./components/HomeSections";
import SchemaSearch from "./components/SchemaSearch";
import SiteDetails, { hasSiteDetails } from "./components/SiteDetails";
import { useSchemaIndex, useSiteInfo } from "./context/data";
import { DEFAULT_TITLE } from "./schema/siteInfo";

const Home = (): JSX.Element => {
    const { Content } = Layout;
    const index = useSchemaIndex();
    const site = useSiteInfo();

    return (
        <Layout className="home">
            <Content className="home-content">
                {/* Decorative: the wordmark below it already gives the name. */}
                <img src={logoMark} className="home-mark" alt="" />
                <h1 className="home-wordmark">{site.title ?? DEFAULT_TITLE}</h1>
                {index.size === 0 ? (
                    <>
                        <h2 className="home-prompt">No schemas were found</h2>
                        <p className="home-note">Schema files (<code>.avsc</code>) go in the schema folder.</p>
                    </>
                ) : (
                    <>
                        <h2 className="home-prompt">Start by selecting or searching for a schema</h2>
                        <SchemaSearch
                            className="home-search"
                            placeholder="Search for a schema"
                            size="large"
                            autoFocus
                        />
                        <Favorites />
                        <RecentlyViewed />
                    </>
                )}
            </Content>
            {/* A site with nothing of its own to say keeps the home page bare. */}
            {hasSiteDetails(site) && (
                <footer className="home-footer">
                    <SiteDetails />
                </footer>
            )}
        </Layout>
    );
};

export default Home;
