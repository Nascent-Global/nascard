import type { Metadata, Viewport } from "next";
import { AppRouterCacheProvider } from "@mui/material-nextjs/v15-appRouter";
import InitColorSchemeScript from "@mui/material/InitColorSchemeScript";
import AppShell from "@/components/AppShell";
import ThemeProvider from "@/components/ThemeProvider";
import Dialogs from "@/components/Dialogs";
import DirectorySync from "@/components/DirectorySync";
import InitLayoutScript from "@/components/InitLayoutScript";
import Toaster from "@/components/Toaster";
import "@fontsource-variable/inter";
import "@fontsource-variable/roboto-mono";
import "@fontsource-variable/newsreader";
import "./globals.css";

export const metadata: Metadata = {
  title: "Nascard — Spaced Repetition Flashcards",
  description: "Offline-first flashcards with spaced repetition.",
  manifest: "/manifest.json",
  icons: {
    // Keep favicon.ico in public/: Turbopack cannot decode the kit's file from app/
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon.svg", type: "image/svg+xml" },
    ],
    apple: "/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FAF9F6" },
    { media: "(prefers-color-scheme: dark)", color: "#111113" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <InitColorSchemeScript attribute="class" defaultMode="system" />
        <InitLayoutScript />
        <AppRouterCacheProvider options={{ enableCssLayer: true }}>
          <ThemeProvider>
            <AppShell>{children}</AppShell>
            <Dialogs />
            <DirectorySync />
            <Toaster />
          </ThemeProvider>
        </AppRouterCacheProvider>
      </body>
    </html>
  );
}
