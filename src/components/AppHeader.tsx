import { Layout } from "antd";
import type { JSX } from "react";
import { Link } from "react-router";
import SchemaSearch from "./SchemaSearch";
import smallLogo from "./small-logo.png";

const AppHeader = (): JSX.Element => {
    const { Header } = Layout;

    return (
        <Header className="app-header" style={{ backgroundColor: "#00092D" }} >
            <Link to="/">
                <h1 style={{ color: "#ffffff", margin: 0 }}>
                    <img src={smallLogo} style={{ width: "42px", marginRight: "15px", marginTop: "-5px" }} alt="logo" />
                    Avro Docs 2.0
                </h1>
            </Link>
            <SchemaSearch className="app-header-search" placeholder="Select a schema" />
        </Header>
    );
};

export default AppHeader;
