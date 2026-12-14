import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { feedTypes, SITE_NAME, SITE_URL } from "../lib/seo";

export type GuideRelatedLink = {
  href: string;
  label: string;
  external?: boolean;
};

export type GuideFaq = {
  question: string;
  answer: string;
};

export function guideMetadata(params: {
  path: string;
  title: string;
  description: string;
}): Metadata {
  const { path, title, description } = params;
  return {
    title: { absolute: title },
    description,
    alternates: {
      types: feedTypes(),
      canonical: `${SITE_URL}${path}`,
    },
    openGraph: {
      title,
      description,
      url: `${SITE_URL}${path}`,
      type: "article",
      siteName: SITE_NAME,
    },
  };
}

function buildFaqJsonLd(faqs: GuideFaq[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: f.answer,
      },
    })),
  };
}

export function GuideShell(props: {
  path: string;
  title: string;
  h1: string;
  eyebrow: string;
  intro?: ReactNode;
  children: ReactNode;
  related?: GuideRelatedLink[];
  faqs?: GuideFaq[];
  sources?: GuideRelatedLink[];
  afterBody?: ReactNode;
}) {
  const {
    path,
    title,
    h1,
    eyebrow,
    intro,
    children,
    related,
    faqs,
    sources,
    afterBody,
  } = props;

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: SITE_URL,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: title,
        item: `${SITE_URL}${path}`,
      },
    ],
  };

  const faqSchema = faqs?.length ? buildFaqJsonLd(faqs) : null;

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 space-y-10">
      {faqSchema && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
        />
      )}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />

      <div>
        <p className="text-xs font-mono uppercase tracking-wider text-emerald-400 mb-2">
          {eyebrow}
        </p>
        <h1 className="text-2xl sm:text-4xl font-extrabold text-slate-50 mb-3">
          {h1}
        </h1>
        {intro ? (
          <div className="max-w-3xl text-sm sm:text-base text-slate-300 leading-relaxed rounded-xl border border-emerald-500/20 bg-emerald-950/20 px-4 py-3">
            {intro}
          </div>
        ) : null}
      </div>

      <div className="space-y-6">{children}</div>

      {afterBody}

      {faqs && faqs.length > 0 ? (
        <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
          <h2 className="text-base font-semibold text-slate-100 mb-4">FAQ</h2>
          <dl className="space-y-4">
            {faqs.map((item) => (
              <div key={item.question}>
                <dt className="text-sm font-semibold text-slate-100">
                  {item.question}
                </dt>
                <dd className="mt-1.5 text-sm text-slate-300 leading-relaxed">
                  {item.answer}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      {related && related.length > 0 ? (
        <nav
          aria-label="Related EA Tracker pages"
          className="rounded-xl border border-slate-800 bg-slate-950/50 p-5"
        >
          <h2 className="text-sm font-semibold text-slate-100 mb-3">
            Related pages
          </h2>
          <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-slate-300">
            {related.map((link) => (
              <li key={link.href + link.label}>
                {link.external ? (
                  <a
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-emerald-300 hover:underline"
                  >
                    {link.label}
                  </a>
                ) : (
                  <Link
                    href={link.href}
                    className="text-emerald-300 hover:underline"
                  >
                    {link.label}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </nav>
      ) : null}

      {sources && sources.length > 0 ? (
        <section className="rounded-xl border border-slate-800 bg-slate-950 p-5 text-xs text-slate-400 leading-relaxed space-y-2">
          <p className="font-semibold text-slate-200">Sources</p>
          <ul className="list-disc pl-5 space-y-1">
            {sources.map((link) => (
              <li key={link.href + link.label}>
                {link.external === false ? (
                  <Link
                    href={link.href}
                    className="text-emerald-300 hover:underline"
                  >
                    {link.label}
                  </Link>
                ) : (
                  <a
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-emerald-300 hover:underline"
                  >
                    {link.label}
                  </a>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
