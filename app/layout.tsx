import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { Suspense } from "react";
import NavigationProgress from "@/components/layout/NavigationProgress";
import ThemeProvider from "@/components/theme/ThemeProvider";
import ThemedToaster from "@/components/theme/ThemedToaster";

// Schibsted Grotesk, served from Skillbridge itself. The Latin file (every English and Filipino letter, ñ included) is
// preloaded with the page, so text shows in the right font sooner; until it arrives, a system font sized to match
// stands in, so nothing jumps when it swaps. The extended-Latin file (₱ and rarer accents) loads only when a page uses one.
const latin = localFont({
  src: "../node_modules/@fontsource-variable/schibsted-grotesk/files/schibsted-grotesk-latin-wght-normal.woff2",
  weight: "400 900",
  style: "normal",
  display: "swap",
  adjustFontFallback: "Arial",
});
const latinExt = localFont({
  src: "../node_modules/@fontsource-variable/schibsted-grotesk/files/schibsted-grotesk-latin-ext-wght-normal.woff2",
  weight: "400 900",
  style: "normal",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{
    prop: "unicode-range",
    value: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF",
  }],
});
// The font stack: the Latin face, then the extended face for the characters Latin lacks, then the matched fallback.
// (next/font gives each font as "'Face', 'Face Fallback'"; the extended face goes between the two.)
const [latinFace, latinFallback] = latin.style.fontFamily.split(",").map((part) => part.trim());
const fontStack = [latinFace, latinExt.style.fontFamily.split(",")[0].trim(), latinFallback, "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"]
  .filter(Boolean).join(", ");

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#161d1a" },
  ],
};

export const metadata: Metadata = {
  title: {
    default: "Skillbridge",
    template: "%s · Skillbridge",
  },
  description: "Career matching, networking and graduate tracing for graduates of every degree program and career field.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // next-themes sets the "dark" class on <html> before the page paints, so the server's markup differs on purpose
    <html lang="en" suppressHydrationWarning style={{ "--font-sans": fontStack } as React.CSSProperties}>
      <body className="flex min-h-screen flex-col">
        <ThemeProvider>
          <Suspense fallback={null}><NavigationProgress /></Suspense>
          <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-card focus:px-3 focus:py-2 focus:shadow">
            Skip to content
          </a>
          {children}
          <ThemedToaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
