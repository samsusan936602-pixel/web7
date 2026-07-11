import type { Metadata } from "next";
import { Cormorant_Garamond, Manrope } from "next/font/google";
import "./globals.css";
import { CartProvider } from "@/commerce/cart/cart-provider";

const display = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-display",
  display: "swap"
});

const sans = Manrope({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-sans",
  display: "swap"
});

export const metadata: Metadata = {
  title: "SLOW PAPER | Stationery for letters, journals and everyday notes",
  description:
    "Premium stationery, pen-pal kits, journals, planners, pens, seals, and paper goods for slow correspondence.",
  metadataBase: new URL("https://slow-paper.example"),
  openGraph: {
    title: "SLOW PAPER",
    description: "Stationery for letters, journals and everyday notes.",
    images: [
      {
        url: "https://images.unsplash.com/photo-1774891937579-53b8cd45516f?auto=format&fit=crop&w=1600&q=85",
        width: 1600,
        height: 1000,
        alt: "A moody writing desk with stationery and books."
      }
    ]
  }
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${display.variable} ${sans.variable}`}><CartProvider>{children}</CartProvider></body>
    </html>
  );
}
