"use client";
import { ThemeProvider as NextThemes } from "next-themes";

// Light (the default), dark, or the device's setting, chosen in Settings → Appearance and kept in this browser.
// The "dark" class goes on <html>; app/globals.css switches every colour token with it.
const ThemeProvider = ({ children }: { children: React.ReactNode }) => (
    <NextThemes attribute="class" defaultTheme="light" enableSystem disableTransitionOnChange storageKey="skillbridge-theme">
        {children}
    </NextThemes>
);

export default ThemeProvider;
