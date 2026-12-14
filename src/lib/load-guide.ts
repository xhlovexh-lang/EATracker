import type { GuideMeta } from "./guides";
import { parseGuideMarkdown } from "./guide-markdown";
import { GUIDE_ARTICLES } from "../content/guides/articles";

export function loadGuideArticle(guide: GuideMeta) {
  const markdown = GUIDE_ARTICLES[guide.sourceFile];
  if (!markdown) {
    throw new Error(`Missing bundled guide article: ${guide.sourceFile}`);
  }
  const parsed = parseGuideMarkdown(markdown);
  return {
    markdown,
    title: parsed.title || guide.h1,
    introPlain: parsed.introPlain,
    body: parsed.body,
  };
}

export function loadGuideMarkdownByFile(sourceFile: string): string {
  const markdown = GUIDE_ARTICLES[sourceFile];
  if (!markdown) {
    throw new Error(`Missing bundled guide article: ${sourceFile}`);
  }
  return markdown;
}
