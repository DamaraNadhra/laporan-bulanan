import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { Direction } from "@/components/ui/direction";
import "./globals.css";
import "./motion.css";

const atkinson = localFont({
  src: "./fonts/atkinson-next-latin.woff2",
  weight: "200 800",
  variable: "--font-atkinson",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Laporan Bulanan", template: "%s · Laporan Bulanan" },
  description: "Laporan bulanan kelompok",
  robots: { index: false, follow: false },
  // On a phone set to English, Chrome's offer to translate covers the field someone is typing in.
  other: { google: "notranslate" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: "#194a3a",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id" className={atkinson.variable}>
      <body>
        <Direction />
        {children}
      </body>
    </html>
  );
}
