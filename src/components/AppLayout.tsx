import { Layout } from "antd";
import AppFooter from "./AppFooter";
import AppHeader from "./AppHeader";

interface PropsType {
    children: JSX.Element | JSX.Element[];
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
