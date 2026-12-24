import { Layout } from "antd";
import type { JSX } from "react";
import logoMark from "./assets/logo-mark.svg";
import SchemaSearch from "./components/SchemaSearch";

const Home = (): JSX.Element => {
    const { Content } = Layout;

    return (
        <Layout className="home">
            <Content className="home-content">
                {/* Decorative: the wordmark below it already gives the name. */}
                <img src={logoMark} className="home-mark" alt="" />
                <h1 className="home-wordmark">Avro Docs</h1>
                <h2 className="home-prompt">Start by selecting or searching for a type</h2>
                <SchemaSearch
                    className="home-search"
                    placeholder="Search for a schema"
                    size="large"
                    autoFocus
                />
            </Content>
        </Layout>
    );
};

export default Home;
