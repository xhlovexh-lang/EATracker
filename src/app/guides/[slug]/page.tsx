import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  GuideShell,
  guideMetadata,
  type GuideRelatedLink,
} from "../../../components/guide-shell";
import {
  ABANDONED_GUIDE_PATH,
  GUIDE_CSV_PUBLIC_PATH,
  NEW_GUIDES,
  getGuideBySlug,
} from "../../../lib/guides";
import { loadGuideArticle } from "../../../lib/load-guide";

export const revalidate = 86400;

export function generateStaticParams() {
  return NEW_GUIDES.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const guide = getGuideBySlug(slug);
  if (!guide) return {};
  return guideMetadata({
    path: guide.path,
    title: guide.title,
    description: guide.description,
  });
}

function relatedFor(slug: string): GuideRelatedLink[] {
  const base: GuideRelatedLink[] = [
    {
      href: ABANDONED_GUIDE_PATH,
      label: "How to tell if Early Access is abandoned",
    },
    {
      href: "/guides/steam-early-access-not-updated-warning",
      label: "Steam 12-month note explained",
    },
    { href: "/methodology", label: "Methodology" },
  ];

  const extras: Record<string, GuideRelatedLink[]> = {
    "check-updates-after-early-access": [
      { href: "/left-early-access", label: "Graduation table (left Early Access)" },
      {
        href: "/guides/do-early-access-games-get-better-after-launch",
        label: "Do games get better after launch?",
      },
      {
        href: "/guides/post-1-0-update-trackers",
        label: "Post-1.0 tracker comparison",
      },
    ],
    "why-early-access-takes-years": [
      {
        href: "/longest-early-access-games",
        label: "Longest Early Access ranking",
      },
      {
        href: "/guides/longest-early-access-games-stories",
        label: "Longest Early Access stories",
      },
      { href: "/coming-to-1-0-soon", label: "Coming to 1.0 soon" },
    ],
    "find-early-access-games-approaching-1-0": [
      { href: "/coming-to-1-0-soon", label: "Coming to 1.0 soon list" },
      {
        href: "/guides/why-early-access-takes-years",
        label: "Why Early Access can take years",
      },
    ],
    "post-1-0-update-trackers": [
      { href: "/left-early-access", label: "Graduation table" },
      {
        href: GUIDE_CSV_PUBLIC_PATH,
        label: "Dec 14, 2026 game-level CSV",
      },
      {
        href: "/guides/do-early-access-games-get-better-after-launch",
        label: "Post-launch improvement data",
      },
    ],
    "do-early-access-games-get-better-after-launch": [
      { href: "/left-early-access", label: "Graduation table" },
      {
        href: GUIDE_CSV_PUBLIC_PATH,
        label: "Download reproducible CSV",
      },
      {
        href: "/guides/check-updates-after-early-access",
        label: "Check updates after Early Access",
      },
    ],
    "longest-early-access-games-stories": [
      {
        href: "/longest-early-access-games",
        label: "Live longest Early Access ranking",
      },
      {
        href: "/guides/why-early-access-takes-years",
        label: "Why Early Access can take years",
      },
      {
        href: "/game/project-zomboid",
        label: "Project Zomboid on EA Tracker",
      },
    ],
    "ea-tracker-vs-manual-steam-research": [
      {
        href: "/game/project-zomboid",
        label: "Project Zomboid on EA Tracker",
      },
      {
        href: "/guides/comparing-early-access-trackers",
        label: "Comparing Early Access trackers",
      },
      {
        href: "/guides/evaluate-patch-history-and-communication",
        label: "Evaluate patch history & communication",
      },
    ],
    "comparing-early-access-trackers": [
      {
        href: "/guides/ea-tracker-vs-manual-steam-research",
        label: "EA Tracker vs manual Steam research",
      },
      { href: "/methodology", label: "EA Tracker methodology" },
      {
        href: ABANDONED_GUIDE_PATH,
        label: "Abandoned-game checklist",
      },
    ],
    "evaluate-patch-history-and-communication": [
      {
        href: "/guides/ea-tracker-vs-manual-steam-research",
        label: "EA Tracker vs manual research",
      },
      {
        href: "/guides/check-updates-after-early-access",
        label: "Check updates after Early Access",
      },
      {
        href: "/recently-updated-early-access-games",
        label: "Recently updated Early Access",
      },
    ],
  };

  return [...(extras[slug] ?? []), ...base];
}

export default async function GuideBySlugPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const guide = getGuideBySlug(slug);
  if (!guide) notFound();

  const article = loadGuideArticle(guide);

  return (
    <GuideShell
      path={guide.path}
      title={guide.title}
      h1={guide.h1}
      eyebrow={guide.eyebrow}
      intro={article.introPlain}
      related={relatedFor(slug)}
    >
      {article.body}
    </GuideShell>
  );
}
