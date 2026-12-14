import Link from "next/link";
import type { ReactNode } from "react";
import { GUIDE_CSV_PUBLIC_PATH } from "./guides";
import { SITE_URL } from "./seo";

/**
 * Minimal Markdown → React for the 2026-12-14 article drafts.
 * Supports headings, paragraphs, tables, links, bold, italic, and lists.
 */

function rewriteHref(href: string): string {
  if (href === "../ea-tracker-2026-12-14.csv" || href.endsWith("ea-tracker-2026-12-14.csv")) {
    return GUIDE_CSV_PUBLIC_PATH;
  }
  if (href.startsWith(SITE_URL)) {
    return href.slice(SITE_URL.length) || "/";
  }
  if (href.startsWith("https://eatrackers.com")) {
    return href.replace("https://eatrackers.com", "") || "/";
  }
  return href;
}

function isInternalHref(href: string): boolean {
  return href.startsWith("/") && !href.startsWith("//");
}

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  // Match [text](url), **bold**, *italic* (non-greedy)
  const token =
    /\[([^\]]+)\]\(([^)]+)\)|\*\*([^*]+)\*\*|\*([^*]+)\*|`([^`]+)`/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let i = 0;
  while ((match = token.exec(text)) !== null) {
    if (match.index > last) {
      nodes.push(text.slice(last, match.index));
    }
    const k = `${keyPrefix}-${i++}`;
    if (match[1] != null && match[2] != null) {
      const href = rewriteHref(match[2]);
      const label = match[1];
      if (isInternalHref(href)) {
        nodes.push(
          <Link key={k} href={href} className="text-emerald-300 hover:underline">
            {label}
          </Link>
        );
      } else {
        nodes.push(
          <a
            key={k}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-emerald-300 hover:underline"
          >
            {label}
          </a>
        );
      }
    } else if (match[3] != null) {
      nodes.push(
        <strong key={k} className="font-semibold text-slate-200">
          {match[3]}
        </strong>
      );
    } else if (match[4] != null) {
      nodes.push(<em key={k}>{match[4]}</em>);
    } else if (match[5] != null) {
      nodes.push(
        <code key={k} className="font-mono text-emerald-300 text-xs">
          {match[5]}
        </code>
      );
    }
    last = match.index + match[0].length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

function splitCells(row: string): string[] {
  const trimmed = row.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((c) => c.trim());
}

function isTableSeparator(line: string): boolean {
  return /^\|?[\s:-]+\|[\s|:-]*$/.test(line.trim());
}

function renderTable(rows: string[], key: string): ReactNode {
  const header = splitCells(rows[0]);
  const body = rows.slice(2).map(splitCells);
  return (
    <div key={key} className="overflow-x-auto rounded-lg border border-slate-800">
      <table className="min-w-full text-left text-sm">
        <thead className="bg-slate-950 text-xs uppercase tracking-wide text-slate-400">
          <tr>
            {header.map((cell, i) => (
              <th key={i} className="px-3 py-2.5 font-medium">
                {renderInline(cell, `${key}-h-${i}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800 text-slate-300">
          {body.map((cells, ri) => (
            <tr key={ri}>
              {cells.map((cell, ci) => (
                <td
                  key={ci}
                  className={`px-3 py-3 align-top ${
                    ci === 0 ? "font-medium text-slate-100" : ""
                  }`}
                >
                  {renderInline(cell, `${key}-r${ri}-c${ci}`)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export type ParsedGuide = {
  title: string;
  /** First prose paragraph after the H1 (plain text for the intro callout). */
  introPlain: string;
  /** Remaining article body after the intro paragraph. */
  body: ReactNode[];
};

function plainFromInlineMarkdown(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1");
}

/**
 * Parse article Markdown into React nodes.
 * Strips the leading H1 (page shell supplies the title).
 * The first paragraph becomes introPlain and is omitted from body.
 */
export function parseGuideMarkdown(markdown: string): ParsedGuide {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  let title = "";
  let introPlain = "";
  const body: ReactNode[] = [];
  let i = 0;
  let block = 0;
  let sawIntro = false;

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) {
      i += 1;
      continue;
    }

    if (line.startsWith("# ")) {
      if (!title) title = line.slice(2).trim();
      i += 1;
      continue;
    }

    if (line.startsWith("## ")) {
      const heading = line.slice(3).trim();
      body.push(
        <h2 key={`h2-${block++}`} className="text-lg font-bold text-slate-100">
          {renderInline(heading, `h2-${block}`)}
        </h2>
      );
      i += 1;
      continue;
    }

    if (line.trim().startsWith("|")) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        tableLines.push(lines[i]);
        i += 1;
      }
      if (tableLines.length >= 2 && isTableSeparator(tableLines[1])) {
        body.push(
          <div
            key={`table-wrap-${block}`}
            className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-4"
          >
            {renderTable(tableLines, `table-${block++}`)}
          </div>
        );
      } else {
        body.push(
          <p
            key={`p-${block++}`}
            className="text-sm text-slate-300 leading-relaxed"
          >
            {renderInline(tableLines.join(" "), `p-${block}`)}
          </p>
        );
      }
      continue;
    }

    if (/^[-*] /.test(line.trim())) {
      const items: string[] = [];
      while (i < lines.length && /^[-*] /.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*] /, ""));
        i += 1;
      }
      body.push(
        <ul
          key={`ul-${block++}`}
          className="list-disc pl-5 space-y-2 text-sm text-slate-300 leading-relaxed"
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item, `li-${block}-${idx}`)}</li>
          ))}
        </ul>
      );
      continue;
    }

    // Paragraph: gather consecutive non-empty, non-special lines
    const para: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].startsWith("#") &&
      !lines[i].trim().startsWith("|") &&
      !/^[-*] /.test(lines[i].trim())
    ) {
      para.push(lines[i].trim());
      i += 1;
    }
    const joined = para.join(" ");
    if (!sawIntro) {
      introPlain = plainFromInlineMarkdown(joined);
      sawIntro = true;
      continue;
    }
    body.push(
      <p key={`p-${block++}`} className="text-sm text-slate-300 leading-relaxed">
        {renderInline(joined, `p-${block}`)}
      </p>
    );
  }

  return { title, introPlain, body };
}
