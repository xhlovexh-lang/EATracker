import type { Metadata } from "next";
import "./globals.css";
import { GoogleAnalytics } from "../components/google-analytics";
import { SiteHeader } from "../components/site-header";
import { SiteFooter } from "../components/site-footer";
import { feedTypes, SITE_NAME, SITE_URL } from "../lib/seo";

export const metadata: Metadata = {
  alternates: { types: feedTypes() },
  metadataBase: new URL(SITE_URL),
  title: {
    default: `Is That Early Access Game Abandoned? | ${SITE_NAME}`,
    template: `%s | ${SITE_NAME}`,
  },
  description: `Check Steam Early Access patch notes, developer announcements and public builds to see which games are still being updated.`,
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    title: `Is That Early Access Game Abandoned? | ${SITE_NAME}`,
    description: `Track Steam Early Access games. Check last patch date, developer post frequency, and 1.0 graduation status before you buy.`,
    url: SITE_URL,
  },
  robots: {
    index: true,
    follow: true,
  },
  verification: {
    google: "ajAjDJF1DI6raVtE2expvM3piVN8iq5GY17ZoIHG7ic",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <head>
        {process.env.NODE_ENV === "production" && (
          <script
            defer
            src="https://www.pvuv.ai/f.js"
            data-site="PaXAbzHU"
            data-api="https://in.pvuv.ai"
          />
        )}
      </head>
      <body className="min-h-screen flex flex-col bg-slate-950 text-slate-100 antialiased selection:bg-emerald-500/30 selection:text-emerald-200">
        <GoogleAnalytics />
        <SiteHeader />
        <main className="flex-1">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
