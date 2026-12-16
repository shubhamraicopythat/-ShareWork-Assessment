import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { SessionRefresh } from "@/components/session/SessionRefresh";
import MentorWidget from "@/components/mentor/MentorWidget";
import { LocaleProvider } from "@/lib/i18n/LocaleContext";
import { SITE_URL } from "@/lib/site";
import "./globals.css";

const inter = Inter({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: "ShareWork",
  // Icons come from the file conventions in this folder: favicon.ico (16/32/48),
  // icon.png (192) and apple-icon.png (180). Next adds the <link rel="icon"> tags.
  title: "Hire Tech Talent at Fixed Prices Worldwide | ShareWork",
  description:
    "Hire vetted developers, designers and AI experts worldwide at fixed prices. Escrow protection, clear scope and a 10% platform fee. Start a project.",
  openGraph: {
    siteName: "ShareWork",
    type: "website",
    locale: "en_IN",
    // Square brand mark until a 1200x630 share image exists.
    images: [
      {
        url: "/brand/sharework-mark-512.png",
        width: 512,
        height: 512,
        alt: "ShareWork",
      },
    ],
  },
  twitter: {
    card: "summary",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${inter.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col bg-white text-zinc-900 custom-scrollbar" style={{ fontFamily: "Inter, sans-serif" }}>
        <LocaleProvider>
          <SessionRefresh />
          {children}
          <MentorWidget />
        </LocaleProvider>
      </body>
    </html>
  );
}