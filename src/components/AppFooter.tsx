import { Layout } from "antd";
import type { JSX } from "react";
import SiteDetails from "./SiteDetails";

const AppFooter = (): JSX.Element => {
    const { Footer } = Layout;
    return (
        <Footer style={{
            textAlign: "center",
            borderTop: "1px solid navy",
            padding: "0",
        }}>
            <SiteDetails />
        </Footer>
    );
};

export default AppFooter;
