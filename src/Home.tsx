import { Layout } from "antd";
import type { JSX } from "react";
import logoMark from "./assets/logo-mark.svg";
import SchemaSearch from "./components/SchemaSearch";
import { useSchemaIndex } from "./context/data";

const Home = (): JSX.Element => {
    const { Content } = Layout;
    const index = useSchemaIndex();

    return (
        <Layout className="home">
            <Content className="home-content">
                {/* Decorative: the wordmark below it already gives the name. */}
                <img src={logoMark} className="home-mark" alt="" />
                <h1 className="home-wordmark">Avro Docs</h1>
                {index.size === 0 ? (
                    <>
                        <h2 className="home-prompt">No schemas were found</h2>
                        <p className="home-note">Schema files (<code>.avsc</code>) go in the schema folder.</p>
                    </>
                ) : (
                    <>
                        <h2 className="home-prompt">Start by selecting or searching for a type</h2>
                        <SchemaSearch
                            className="home-search"
                            placeholder="Search for a schema"
                            size="large"
                            autoFocus
                        />
                    </>
                )}
            </Content>
        </Layout>
    );
};

export default Home;
