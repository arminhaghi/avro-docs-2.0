import { Component, ReactNode } from "react";
import ErrorMessage from "./ErrorMessage";

interface PropsType {
    children: ReactNode;
}

/** Shows a message instead of a blank page when rendering fails. Give it a `key` to reset it. */
class ErrorBoundary extends Component<PropsType, { failed: boolean }> {
    state = { failed: false };

    static getDerivedStateFromError(): { failed: boolean } {
        return { failed: true };
    }

    render(): ReactNode {
        if (this.state.failed) {
            return <ErrorMessage message="Something went wrong while displaying this schema." />;
        }
        return this.props.children;
    }
}

export default ErrorBoundary;
