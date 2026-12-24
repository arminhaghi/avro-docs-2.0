import type { JSX } from "react";
import errorImage from "../error.png";

interface PropsType {
    message: string;
    detail?: string;
}

const ErrorMessage = ({ message, detail }: PropsType): JSX.Element => (
    <div role="alert">
        <img src={errorImage} alt="Error Loading" />
        <p style={{ fontWeight: 900 }}>{message}</p>
        {detail && <p>{detail}</p>}
    </div>
);

export default ErrorMessage;
