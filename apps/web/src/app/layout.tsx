import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import { Providers } from "@/components/layout/Providers";
import "./globals.css";

export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f8fa" },
    { media: "(prefers-color-scheme: dark)", color: "#080a0d" },
  ],
};

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "") ||
  "https://kyro-one-bice.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "kyro — Earnings Prediction Market on Robinhood Chain",
  description:
    "On-chain parimutuel prediction market for tokenized stock earnings on Robinhood Chain.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "kyro — Earnings Prediction Market on Robinhood Chain",
    description:
      "On-chain parimutuel prediction market for tokenized stock earnings on Robinhood Chain.",
    url: siteUrl,
    siteName: "kyro",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "kyro — Earnings Prediction Market on Robinhood Chain",
    description:
      "On-chain parimutuel prediction market for tokenized stock earnings on Robinhood Chain.",
  },
  icons: {
    icon: [{ url: "/favicon.svg", type: "image/svg+xml" }],
    shortcut: "/favicon.svg",
    apple: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}
    >
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
