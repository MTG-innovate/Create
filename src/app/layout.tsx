import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible, Figtree } from "next/font/google";
import "./globals.css";

const figtree = Figtree({ variable: "--font-figtree", weight: ["500", "600", "700", "800"], subsets: ["latin"] });
const atkinson = Atkinson_Hyperlegible({ variable: "--font-atkinson", weight: ["400", "700"], subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Josiah Care",
  description: "Everyone caring for your child, on the same page. One shared place for visits, medicines, feeds and notes.",
  appleWebApp: { title: "Josiah Care", statusBarStyle: "default" },
  icons: { apple: "/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F5F8F8" },
    { media: "(prefers-color-scheme: dark)", color: "#111A1C" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${figtree.variable} ${atkinson.variable}`}>
      <body>{children}</body>
    </html>
  );
}
