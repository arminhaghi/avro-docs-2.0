import { Layout } from "antd";
import type { JSX } from "react";
import { Link } from "react-router";
import logoMark from "../assets/logo-mark.svg";
import SchemaSearch from "./SchemaSearch";

const AppHeader = (): JSX.Element => {
    const { Header } = Layout;

    return (
        <Header className="app-header" style={{ backgroundColor: "#00092D" }} >
            <Link to="/">
                <h1 className="app-title">
                    <img src={logoMark} className="app-title-mark" alt="" />
                    Avro Docs
                </h1>
            </Link>
            <SchemaSearch className="app-header-search" placeholder="Select a schema" />
        </Header>
    );
};

export default AppHeader;
