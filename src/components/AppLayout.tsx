import { Layout } from "antd";
import type { JSX, ReactNode } from "react";
import AppFooter from "./AppFooter";
import AppHeader from "./AppHeader";

interface PropsType {
    children: ReactNode;
}

const AppLayout = (props: PropsType): JSX.Element => {
    const { Content } = Layout;

    return (
        <Layout style={{ minHeight: "100vh" }}>
            <AppHeader />
            <Content className="content-layout">
                {props.children}
            </Content>
            <AppFooter />
        </Layout>
    );
};

export default AppLayout;
