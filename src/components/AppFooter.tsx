import { Layout } from "antd";
import type { JSX } from "react";

const AppFooter = (): JSX.Element => {
    const { Footer } = Layout;
    return (
        <Footer style={{
            textAlign: "center",
            borderTop: "1px solid navy",
            padding: "0",
        }}>
            Avro Docs
        </Footer>
    );
};

export default AppFooter;
