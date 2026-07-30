import type { Metadata, Viewport } from "next";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  title: "Morning Digest — Daily AI Executive Briefing",
  description:
    "Daily automated briefing synthesizing 25+ RSS news feeds across AI, Tech, World Markets, and Trending topics powered by Gemini AI.",
  keywords: ["AI News", "Morning Briefing", "Tech Digest", "Gemini AI", "Daily Executive Briefing"],
  authors: [{ name: "Morning Digest Bot" }],
  icons: {
    icon: "/icon.png",
    shortcut: "/icon.png",
    apple: "/icon.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="light">
      <body>{children}</body>
    </html>
  );
}
