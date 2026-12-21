import type { Metadata } from "next";
import { pageUrls } from "../../lib/seo";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "Privacy Policy for EA Tracker.",
  ...pageUrls("/privacy"),
};

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 space-y-5 text-sm text-slate-300 leading-relaxed">
      <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-50">
        Privacy Policy
      </h1>
      <p>
        EA Tracker does not collect, request, or store Steam user account data or Steam login credentials.
      </p>
      <h2 className="text-base font-bold text-slate-100">
        1. Information We Collect
      </h2>
      <p>
        We collect information voluntarily submitted through our Developer Correction Form (<code className="font-mono">/report</code>), where an email address is optional and used solely to notify you when a data correction request has been reviewed.
      </p>
      <p>
        When you claim a game, we store your work email, proof link and verification note for manual
        review. We use Resend to send publishing codes to verified contacts. Your claim details stay
        private. Publishing makes your statement and its publication date public on the game page.
      </p>
      <p>
        If you request Early Access Weekly, we store your email address, confirmation and delivery
        status, and a private unsubscribe token. Resend processes your address to deliver confirmation
        and weekly emails. Weekly delivery starts only after you confirm. Unsubscribing deletes your
        subscriber record. Unconfirmed links expire after 24 hours and expired requests are removed
        during the weekly job.
      </p>
      <p>
        Game alerts are separate from Early Access Weekly. We store your email, game ID,
        confirmation status, private unsubscribe token and public build history for delivery.
        Resend handles confirmation and alert emails. Unconfirmed links expire in 24 hours.
        Unsubscribing removes that game subscription and its delivery records only.
      </p>
      <p>
        We store your work email, channel URL and topics to respond to creator inquiries.
        These requests do not enroll you in email updates. We record signup and conversion
        events by entry point and game ID where applicable. We keep confirmation and
        unsubscribe counts without email addresses or private tokens.
      </p>
      <p>
        We also use Google Analytics 4 (GA4) to measure anonymous page views and basic usage on this site (Measurement ID class <code className="font-mono">G-…</code>). GA4 may set cookies or use similar identifiers according to Google&apos;s policies; we do not use it to identify Steam accounts or sell personal data.
      </p>
      <p>
        We use PVUV to measure page views, visits and referral traffic. PVUV receives the page
        URL, referrer and browser information and may use cookies to distinguish visits.
      </p>
      <h2 className="text-base font-bold text-slate-100">
        2. Public Game Data
      </h2>
      <p>
        All game metadata, patch timestamps, and announcement titles displayed on this website originate from public Steam store and community endpoints regarding commercial software products.
      </p>
    </div>
  );
}
