import { CheckOutlined, CopyOutlined } from "@ant-design/icons";
import { Button, message } from "antd";
import { useEffect, useRef, useState, type JSX } from "react";

/** How long, in milliseconds, the button says that it has copied. */
const COPIED_FOR = 2000;

const CopySchemaButton = ({ text }: { text: string }): JSX.Element => {
    const [copied, setCopied] = useState(false);
    const [messages, messageHolder] = message.useMessage();
    const timerRef = useRef<number>(undefined);

    useEffect(() => () => window.clearTimeout(timerRef.current), []);

    const copy = async () => {
        window.clearTimeout(timerRef.current);
        try {
            // Throws too where there is no clipboard, as on a site served over plain HTTP.
            await navigator.clipboard.writeText(text);
        } catch (error) {
            console.error(error);
            setCopied(false);
            messages.error("The schema could not be copied.");
            return;
        }
        setCopied(true);
        timerRef.current = window.setTimeout(() => setCopied(false), COPIED_FOR);
    };

    return (
        <>
            {messageHolder}
            <Button
                className="copy-schema"
                icon={copied ? <CheckOutlined aria-hidden /> : <CopyOutlined aria-hidden />}
                onClick={copy}
            >
                {copied ? "Copied" : "Copy schema"}
            </Button>
            {/* Screen readers do not announce a button whose label changes. */}
            <span className="visually-hidden" role="status">{copied ? "Schema copied to the clipboard" : ""}</span>
        </>
    );
};

export default CopySchemaButton;
