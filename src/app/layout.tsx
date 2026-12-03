import type { Metadata, Viewport } from "next";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "./globals.css";
import Cursor from "@/components/Cursor";
import { SITE_URL } from "@/lib/demo";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Liquidation Autopsy — what actually killed your Phoenix trade",
  description: "Paste a Phoenix perps wallet. Replay the liquidation, see what caused the loss, and the exact math that would have saved it.",
  openGraph: { title: "Liquidation Autopsy", description: "What actually killed your Phoenix trade?", type: "website" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { themeColor: "#0b0a0d", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        {children}
        <Cursor />
      </body>
    </html>
  );
}
