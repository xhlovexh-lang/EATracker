import { alertPilot } from "../src/config/alert-pilot";
import { CANONICAL_ORIGIN } from "../src/config/site";
import { shiftDay, type Row, type Window } from "./gsc-api";

type Item = { appid?: number; status?: string; slug: string; name: string; variant?: "A" | "B" };
export type Catalog = { items: Item[]; experimentStart: string | null };
type Input = {
  period: Window; pages: Row[]; pairs: Row[]; catalog: Catalog;
  listPaths: string[]; regional?: Row[]; experimentPages?: Row[];
};

function pathOf(value: string) {
  const url = new URL(value, CANONICAL_ORIGIN);
  if (url.origin !== CANONICAL_ORIGIN) return null;
  return url.pathname.replace(/\/+$/, "") || "/";
}
function escapeCell(text: string) {
  return text.replace(/[\r\n]+/g, " ").replace(/[&<>|\\`*_\[\]]/g, c => "&#" + c.charCodeAt(0) + ";");
}
const percent = (clicks: number, impressions: number) =>
  impressions ? (100 * clicks / impressions).toFixed(2) + "%" : "—";
const metrics = (r: Row) => [r.impressions, r.clicks, percent(r.clicks, r.impressions), r.position.toFixed(2)];
const volume = (a: Row, b: Row) => b.impressions - a.impressions;
const normalize = (text: string) => text.normalize("NFKC").toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const intent = (text: string) => normalize(text)
  .replace(/\b(?:is|the|a|an|on|has|been|steam|early access|game|games|still|being|last|updated?|updates|abandoned|dead|alive|status|development|in|when|was|patch|notes)\b/g, "")
  .replace(/ +/g, " ").trim();

function table(headers: string[], rows: (number | string)[][]) {
  if (!rows.length) return "本期没有符合条件的记录。";
  return [headers, headers.map(() => "---"), ...rows]
    .map(cells => "| " + cells.map(c => escapeCell(String(c))).join(" | ") + " |").join("\n");
}

export function pilotTable(catalog: Catalog, regional: Row[]) {
  const games = catalog.items.filter(g => g.appid != null && alertPilot.has(g.appid));
  const targets = [
    { path: "/longest-early-access-games", status: "时长榜", variant: "—" },
    ...games.map(g => ({ path: "/game/" + g.slug, status: g.status ?? "—", variant: g.variant ?? "—" })),
  ];
  const rows = targets.map(({ path, status, variant }) => {
    let usa = 0, can = 0, clicks = 0, weighted = 0;
    for (const r of regional) {
      const country = r.keys[1].toLowerCase();
      if ((country !== "usa" && country !== "can") || pathOf(r.keys[0]) !== path) continue;
      if (country === "usa") usa += r.impressions;
      else can += r.impressions;
      clicks += r.clicks;
      weighted += r.impressions * r.position;
    }
    const total = usa + can;
    return { total, cells: [path, status, variant, usa, can, total, clicks, percent(clicks, total),
      total ? (weighted / total).toFixed(2) : "—"] };
  });
  return [
    "## 美国和加拿大的试点页面",
    `目录匹配 ${games.length}/${alertPilot.size} 款游戏。两国合计 CTR 按总点击和总展示计算，排名按展示加权。0 表示本期未返回展示。标题组沿用现有实验。`,
    table(["页面", "状态", "标题组", "美国展示", "加拿大展示", "总展示", "点击", "CTR", "排名"],
      rows.sort((a,b) => b.total - a.total).map(r => r.cells)),
  ].join("\n\n");
}

export function renderReport(input: Input) {
  const { period, pages, pairs, catalog, listPaths, experimentPages } = input;
  const dedicated = new Set(["ea tracker", "eatrackers", "ea trackers"]);
  const groups = new Map<string, "A" | "B">();
  for (const game of catalog.items) {
    dedicated.add(normalize(game.name));
    dedicated.add(normalize(game.slug));
    if (game.variant) groups.set("/game/" + game.slug, game.variant);
  }
  for (const path of listPaths) {
    const name = path.replace(/^\/(guides|lists|genre)\//, "");
    if (normalize(name)) dedicated.add(normalize(name));
    if (intent(name)) dedicated.add(intent(name));
  }
  const rewrites = pages.filter(r => {
    const path = pathOf(r.keys[0]);
    return path && !groups.has(path) && r.position >= 5 && r.position <= 20 &&
      r.impressions >= 100 && r.clicks / r.impressions < 0.02;
  }).sort(volume);

  const queries = new Map<string, Map<string, Row>>();
  for (const row of pairs) {
    const [query, page] = row.keys;
    const path = pathOf(page);
    if (!path || !row.impressions) continue;
    const paths = queries.get(query) ?? new Map<string, Row>();
    const prev = paths.get(path);
    if (!prev || prev.impressions < row.impressions) paths.set(path, row);
    queries.set(query, paths);
  }
  const byQuery = Array.from(queries, ([query, paths]) => ({
    query, paths, impressions: Array.from(paths.values()).reduce((n,r) => n + r.impressions, 0),
  })).sort((a, b) => b.impressions - a.impressions);
  const gaps = byQuery.filter(({ query }) =>
    !dedicated.has(normalize(query)) && !dedicated.has(intent(query)));
  const overlap = byQuery.filter(q => q.paths.size > 1);

  const start = catalog.experimentStart;
  const end = start ? shiftDay(start, 27) : null;
  const sections = [
    "# EA Tracker 每周搜索报告",
    period.startDate + " 至 " + period.endDate + "，按太平洋时间统计 28 天的 Google 网页搜索最终数据。",
    "## 1. 标题与描述候选",
    "平均排名 5–20，展示至少 100 次，点击率低于 2%。按展示量排序，排除实验页。每周人工复核前 3–5 页，记录改前数据和改动，四周后回看。",
    table(["页面", "展示", "点击", "CTR", "平均排名"],
      rewrites.map(r => [r.keys[0], ...metrics(r)])),
    "## 2. 可能缺少专页的查询",
    "按游戏名、路径和常见状态词匹配。先检查搜索意图和现有页面，再决定是否新建。",
    table(["查询", "各页展示合计", "主要落地页"], gaps.map(q =>
      [q.query, q.impressions, [...q.paths].sort((a,b) => volume(a[1],b[1]))[0][0]])),
    "## 3. 同一查询下的多个页面",
    "忽略参数、锚点和尾斜杠。同一路径保留展示量最高的 URL。确认意图重叠后再考虑合并。",
    table(["查询", "路径", "展示", "点击", "CTR", "平均排名"], overlap.flatMap(q =>
      [...q.paths].map(([path, r]) => [q.query, path, ...metrics(r)]))),
    "## 游戏页标题实验",
  ];
  if (start && end) {
    sections.push(start + " 至 " + end + "。AppID 十位偶数为 A，奇数为 B。按当前符合条件的页面汇总，CTR 为总点击除以总展示。");
    if (!experimentPages) sections.push("尚未取得完整的四周最终数据，暂不比较。");
    else {
      const scores = (["A", "B"] as const).map(group => {
        const rows = experimentPages.filter(r => groups.get(pathOf(r.keys[0]) ?? "") === group);
        const clicks = rows.reduce((n, r) => n + r.clicks, 0);
        const impressions = rows.reduce((n, r) => n + r.impressions, 0);
        return [group, [...groups.values()].filter(v => v === group).length, impressions, clicks, percent(clicks, impressions)];
      });
      sections.push(table(["组别", "符合条件的页数", "展示", "点击", "CTR"], scores));
      sections.push("复核样本量、排名变化和实验期间退出抢先体验的游戏，再决定保留哪套标题。");
    }
  } else sections.push("实验尚未启用。本期仅作为基线。");
  if (input.regional) sections.push(pilotTable(catalog, input.regional));
  sections.push("页面指标来自独立的页面维度查询。查询与页面组合受 Google 隐私过滤和行数限制，无法覆盖所有搜索。");
  return sections.join("\n\n") + "\n";
}
