import type { Metadata } from "next";
import "./globals.css";
import { CartProvider } from "@/commerce/cart/cart-provider";

export const metadata: Metadata = {
  title: "SLOW PAPER | Stationery for letters, journals and everyday notes",
  description:
    "Premium stationery, pen-pal kits, journals, planners, pens, seals, and paper goods for slow correspondence.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://cobrfortex.com"),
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
      <body
        style={
          {
            "--font-display": "Georgia, 'Times New Roman', serif",
            "--font-sans": "Inter, system-ui, sans-serif"
          } as React.CSSProperties
        }
      >
        <CartProvider>{children}</CartProvider>
      </body>
    </html>
  );
}
