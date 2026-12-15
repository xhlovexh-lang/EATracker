import { CANONICAL_ORIGIN } from "../config/site";

export function badgeLinks(slug: string) {
  const path = encodeURIComponent(slug);
  const page = `${CANONICAL_ORIGIN}/game/${path}`;
  const image = `${CANONICAL_ORIGIN}/badge/${path}.svg`;
  return {
    page, image,
    codes: {
      Markdown: `[![Steam Early Access status](${image})](${page})`,
      HTML: `<a href="${page}"><img src="${image}" alt="Steam Early Access status"></a>`,
      BBCode: `[url=${page}][img]${image}[/img][/url]`,
    },
  };
}
