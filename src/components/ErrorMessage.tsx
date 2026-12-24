import { Result } from "antd";
import type { JSX, ReactNode } from "react";

interface PropsType {
    message: string;
    detail?: string;
    /** A way onward, shown below the detail. */
    children?: ReactNode;
}

const ErrorMessage = ({ message, detail, children }: PropsType): JSX.Element => (
    <Result
        className="error-message"
        role="alert"
        status="warning"
        title={<h2>{message}</h2>}
        subTitle={detail}
        extra={children}
    />
);

export default ErrorMessage;
