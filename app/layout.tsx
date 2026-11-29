import type { Metadata } from "next";
import "./globals.css";
import AnalyticsBeacon from "./components/analytics-beacon";
import JsonLd from "./components/json-ld";
import {
  SITE_DESCRIPTION,
  SITE_LANGUAGE,
  organizationSchema,
  pageMetadata,
  softwareAppSchema,
  websiteSchema,
} from "@/lib/seo";

const verification = {
  ...(process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
    ? { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION }
    : {}),
  ...(process.env.NEXT_PUBLIC_BING_VERIFICATION
    ? { "msvalidate.01": process.env.NEXT_PUBLIC_BING_VERIFICATION }
    : {}),
  ...(process.env.NEXT_PUBLIC_YANDEX_VERIFICATION
    ? { "yandex-verification": process.env.NEXT_PUBLIC_YANDEX_VERIFICATION }
    : {}),
};

export const metadata: Metadata = {
  ...pageMetadata({
    title: "Export ClickUp Chat to PDF, Markdown & CSV | Filekind",
    description: SITE_DESCRIPTION,
    path: "/",
    keywords: [
      "export ClickUp chat",
      "ClickUp chat to PDF",
      "ClickUp chat export",
      "ClickUp messages to CSV",
      "ClickUp messages to Markdown",
    ],
  }),
  title: {
    default: `Export ClickUp Chat to PDF, Markdown & CSV | Filekind`,
    template: "%s | Filekind",
  },
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://filekind.tech"),
  applicationName: "Filekind",
  authors: [{ name: "Filekind" }],
  category: "utilities",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48", type: "image/x-icon" },
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon-48.png", sizes: "48x48", type: "image/png" },
      { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16.png", sizes: "16x16", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
  },
  manifest: "/site.webmanifest",
  ...(Object.keys(verification).length ? { verification } : {}),
};

const siteSchemas = [
  organizationSchema(),
  websiteSchema(),
  softwareAppSchema({
    name: "Filekind",
    description: SITE_DESCRIPTION,
    path: "/",
    category: "UtilitiesApplication",
    features: [
      "Export ClickUp Chat channels and direct messages",
      "Save ClickUp transcripts as printable PDF",
      "Download ClickUp transcripts as Markdown",
      "Download ClickUp transcripts as CSV",
      "Keep messages private in the browser",
    ],
  }),
];

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang={SITE_LANGUAGE}>
      <body>
        <AnalyticsBeacon />
        <JsonLd data={siteSchemas} />
        {children}
      </body>
    </html>
  );
}

