import { Layout } from "antd";
import type { JSX } from "react";
import SchemaSearch from "./components/SchemaSearch";
import logo from "./components/logo-1.png";

const Home = (): JSX.Element => {
    const { Content } = Layout;

    return (
        <Layout style={{
            height: "100vh",
            backgroundColor: "#00092D",
        }}>
            <Content className="content-layout">
                <img src={logo} style={{ display: "block", margin: "auto", width: "300px", marginTop: 100 }} alt="home-logo" />
                <div style={{ marginTop: 100, textAlign: "center" }}>
                    <h2 style={{ color: "white" }}>Start by selecting or searching for a type</h2>
                    <SchemaSearch
                        className="home-search"
                        style={{ width: "50%", minWidth: 280 }}
                        placeholder="Search for a schema"
                        size="large"
                        autoFocus
                    />
                </div>
            </Content>
        </Layout>

    );
};

export default Home;
