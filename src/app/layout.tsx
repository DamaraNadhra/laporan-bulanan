import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { SideMenu } from "@/components/menu/side-menu";
import { Direction } from "@/components/ui/direction";
import { LanguageProvider } from "@/lib/language/client";
import { getLang, getT } from "@/lib/language/server";
import "./globals.css";
import "./motion.css";
import "./desk.css";

const atkinson = localFont({
  src: "./fonts/atkinson-next-latin.woff2",
  weight: "200 800",
  variable: "--font-atkinson",
  display: "swap",
});

const metadata: Metadata = {
  title: { default: "Laporan Bulanan", template: "%s · Laporan Bulanan" },
  robots: { index: false, follow: false },
  // On a phone set to English, Chrome's offer to translate covers the field someone is typing in.
  other: { google: "notranslate" },
};

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { ...metadata, description: t("Laporan bulanan kelompok", "Monthly report of the kelompok") };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: "#194a3a",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const lang = await getLang();
  return (
    <html lang={lang} className={atkinson.variable}>
      <body>
        <Direction />
        <LanguageProvider lang={lang}>
          <SideMenu />
          {children}
        </LanguageProvider>
      </body>
    </html>
  );
}
