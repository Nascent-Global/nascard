import type { Metadata, Viewport } from "next";
import { AppRouterCacheProvider } from "@mui/material-nextjs/v15-appRouter";
import InitColorSchemeScript from "@mui/material/InitColorSchemeScript";
import AppShell from "@/components/AppShell";
import ConfirmDialog from "@/components/ConfirmDialog";
import ThemeProvider from "@/components/ThemeProvider";
import ProfilePicker from "@/components/ProfilePicker";
import CardEditorDialog from "@/components/CardEditorDialog";
import CreateDeckDialog from "@/components/CreateDeckDialog";
import DeckSettingsDialog from "@/components/DeckSettingsDialog";
import ShareDeckDialog from "@/components/ShareDeckDialog";
import CramDialog from "@/components/CramDialog";
import CommandPalette from "@/components/CommandPalette";
import ImageOcclusionDialog from "@/components/ImageOcclusionDialog";
import ImportExportDialog from "@/components/ImportExportDialog";
import PreferencesDialog from "@/components/PreferencesDialog";
import AddDirectoryDialog from "@/components/AddDirectoryDialog";
import DirectorySync from "@/components/DirectorySync";
import DirectoryOptionsDialog from "@/components/DirectoryOptionsDialog";
import AboutDialog from "@/components/AboutDialog";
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
        <AppRouterCacheProvider options={{ enableCssLayer: true }}>
          <ThemeProvider>
            <AppShell>{children}</AppShell>
            <ProfilePicker />
            <CardEditorDialog />
            <CreateDeckDialog />
            <DeckSettingsDialog />
            <AddDirectoryDialog />
            <DirectoryOptionsDialog />
            <DirectorySync />
            <ShareDeckDialog />
            <CramDialog />
            <CommandPalette />
            <ImageOcclusionDialog />
            <ImportExportDialog />
            <PreferencesDialog />
            <AboutDialog />
            <ConfirmDialog />
            <Toaster />
          </ThemeProvider>
        </AppRouterCacheProvider>
      </body>
    </html>
  );
}
