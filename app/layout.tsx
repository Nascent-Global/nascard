import type { Metadata, Viewport } from "next";
import MenuBar from "@/components/Menubar";
import Options from "@/components/Options";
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
import AboutDialog from "@/components/AboutDialog";
import MobileNav from "@/components/MobileNav";
import Toaster from "@/components/Toaster";
import "./globals.css";

export const metadata: Metadata = {
  title: "Nascard — Spaced Repetition Flashcards",
  description: "Offline-first Anki-like flashcard app powered by IndexedDB, SM-2, FSRS, Markdown, and KaTeX.",
  manifest: "/manifest.json",
  icons: {
    icon: "/icon.svg",
    apple: "/icon.svg",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f9f8f6" },
    { media: "(prefers-color-scheme: dark)", color: "#121211" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="flex min-h-screen flex-col bg-background text-foreground">
        <MenuBar />
        <ThemeProvider>
          <Options />
          <main className="flex flex-1 flex-col pb-16 sm:pb-0">{children}</main>
          <MobileNav />
          <ProfilePicker />
          <CardEditorDialog />
          <CreateDeckDialog />
          <DeckSettingsDialog />
          <ShareDeckDialog />
          <CramDialog />
          <CommandPalette />
          <ImageOcclusionDialog />
          <ImportExportDialog />
          <PreferencesDialog />
          <AboutDialog />
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
