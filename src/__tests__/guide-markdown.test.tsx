import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { parseGuideMarkdown } from "../lib/guide-markdown";
import { ALL_PUBLIC_GUIDE_PATHS, NEW_GUIDES } from "../lib/guides";

describe("guide markdown", () => {
  it("rewrites the snapshot CSV link to the public download path", () => {
    const md = `# Title

Intro paragraph.

## Section

See the [snapshot](../ea-tracker-2026-12-14.csv) for counts.
`;
    const { body } = parseGuideMarkdown(md);
    const html = renderToStaticMarkup(<>{body}</>);
    expect(html).toContain('href="/data/ea-tracker-2026-12-14.csv"');
    expect(html).not.toContain("../ea-tracker-2026-12-14.csv");
  });

  it("rewrites absolute eatrackers.com links to site-relative paths", () => {
    const md = `# Title

Intro.

## Section

Open [the list](https://eatrackers.com/left-early-access) next.
`;
    const { body } = parseGuideMarkdown(md);
    const html = renderToStaticMarkup(<>{body}</>);
    expect(html).toContain('href="/left-early-access"');
  });

  it("keeps the first paragraph as introPlain and out of the body", () => {
    const md = `# Title

First sentence stays in the callout.

## Heading

Second paragraph stays in the body.
`;
    const parsed = parseGuideMarkdown(md);
    expect(parsed.introPlain).toBe("First sentence stays in the callout.");
    const html = renderToStaticMarkup(<>{parsed.body}</>);
    expect(html).toContain("Heading");
    expect(html).toContain("Second paragraph stays in the body.");
    expect(html).not.toContain("First sentence stays in the callout.");
  });
});

describe("guide catalog", () => {
  it("registers nine new guides plus the two existing guide URLs", () => {
    expect(NEW_GUIDES).toHaveLength(9);
    expect(ALL_PUBLIC_GUIDE_PATHS).toContain(
      "/guides/how-to-tell-if-early-access-game-is-abandoned"
    );
    expect(ALL_PUBLIC_GUIDE_PATHS).toContain(
      "/guides/steam-early-access-not-updated-warning"
    );
    expect(ALL_PUBLIC_GUIDE_PATHS).toContain(
      "/guides/do-early-access-games-get-better-after-launch"
    );
  });
});
