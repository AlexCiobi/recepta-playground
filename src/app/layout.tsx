import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, DM_Sans } from "next/font/google";
import "./globals.css";

const heading = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin", "latin-ext"],
  weight: ["500", "600", "700"],
});

const body = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "Receptio — încearcă recepționerul",
  description:
    "Vorbește, scrie sau lasă o recenzie unui recepționer AI pe o afacere ca a ta, și vezi ce ajunge în agendă.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#1b1440",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ro" className={`${heading.variable} ${body.variable}`}>
      <body className="font-[family-name:var(--font-dm-sans)] antialiased">
        <div className="bg-scene" aria-hidden />
        <div className="relative z-10">{children}</div>
      </body>
    </html>
  );
}
