import { ConfigProvider, type ThemeConfig } from "antd";
import type { JSX } from "react";
import { HashRouter, Route, Routes } from "react-router";
import Home from "./Home";
import Item from "./Item";
import AppLayout from "./components/AppLayout";
import { SchemaIndexProvider } from "./context/data";
import "antd/dist/reset.css";
import "./App.css";

/** Keeps the colours and corners the site had before antd changed its defaults. */
const theme: ThemeConfig = {
    token: {
        colorPrimary: "#1890ff",
        colorLink: "#1890ff",
        colorBgLayout: "#f0f2f5",
        borderRadius: 2,
    },
    components: {
        Layout: {
            headerPadding: "0 50px",
        },
    },
};

export default function App(): JSX.Element {
    return (
        // Tags keep a gap after them, so that the branches of a union do not touch.
        <ConfigProvider theme={theme} tag={{ styles: { root: { marginInlineEnd: 8 } } }}>
            <SchemaIndexProvider>
                <HashRouter>
                    <Routes>
                        <Route path="/" element={<Home />} />
                        <Route path="/:item/*" element={<AppLayout><Item /></AppLayout>} />
                    </Routes>
                </HashRouter>
            </SchemaIndexProvider>
        </ConfigProvider>
    );
}
