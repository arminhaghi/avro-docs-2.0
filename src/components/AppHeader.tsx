import { Layout } from "antd";
import type { JSX } from "react";
import { Link } from "react-router";
import logoMark from "../assets/logo-mark.svg";
import { useSiteInfo } from "../context/data";
import { DEFAULT_TITLE } from "../schema/siteInfo";
import SchemaSearch from "./SchemaSearch";

const AppHeader = (): JSX.Element => {
    const { Header } = Layout;
    const { title = DEFAULT_TITLE } = useSiteInfo();

    return (
        <Header className="app-header" style={{ backgroundColor: "#00092D" }} >
            <Link to="/" className="app-home-link">
                {/* A long title is cut off on screen, so it is also here in full. */}
                <h1 className="app-title" title={title}>
                    <img src={logoMark} className="app-title-mark" alt="" />
                    <span className="app-title-text">{title}</span>
                </h1>
            </Link>
            <SchemaSearch className="app-header-search" placeholder="Select a schema" />
        </Header>
    );
};

export default AppHeader;
