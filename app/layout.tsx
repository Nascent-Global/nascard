import type { Metadata } from "next";
import MenuBar from "@/components/Menubar";
import "./globals.css";

export const metadata: Metadata = {
  title: "Nascard",
  description: "Nascard - Flashcard app by Aether: Nascent",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="flex flex-col h-screen">
        <MenuBar />
        {children}
      </body>
    </html>
  );
}
