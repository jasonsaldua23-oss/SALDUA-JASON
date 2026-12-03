"use client";
import { useTheme } from "next-themes";
import { Toaster } from "sonner";

// the green and red pop-up messages, in the light or dark version to match the page
const ThemedToaster = () => {
    const { resolvedTheme } = useTheme();
    return <Toaster theme={resolvedTheme === "dark" ? "dark" : "light"} position="top-right" richColors />;
}

export default ThemedToaster;
