import { STATUS_META, type GameStatusType } from "../config/status";
import { getAdjustedStatusLabel, getLastUpdateAt, type GameRecord } from "./catalog";
import { daysBetweenUtc, toUtcDate } from "./status-engine";

// SVGs and social cards render outside the site's Tailwind stylesheet.
const colors: Record<GameStatusType, string> = {
  active: "#34d399",
  slowing: "#fbbf24",
  stalled: "#fb923c",
  likely_abandoned: "#fb7185",
  left_early_access: "#38bdf8",
  not_enough_data: "#94a3b8",
};

export function shareStatus(game: GameRecord, now = new Date()) {
  const update = toUtcDate(getLastUpdateAt(game));
  const adjusted = getAdjustedStatusLabel(game);
  const status = adjusted.activityScoreNote ? "stalled" : game.status;
  return {
    color: colors[status],
    label: adjusted.activityScoreNote ? adjusted.titleShortLabel : STATUS_META[status].label,
    days: update ? daysBetweenUtc(update, now) : null,
  };
}

export function renderBadge(game: GameRecord | null, now = new Date()) {
  // Only fixed labels and a computed day count enter the XML. Never echo a slug or game name.
  const status = game ? shareStatus(game, now) : null;
  const color = status?.color ?? colors.not_enough_data;
  const label = status?.label ?? "unknown";
  const update = !status ? "" : status.days === null ? " · No update recorded" : ` · updated ${status.days}d ago`;
  const text = label + update;
  const width = 113 + Math.ceil(text.length * 7.35);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="30" viewBox="0 0 ${width} 30" role="img" aria-labelledby="title">
  <title id="title">EA status: ${text}</title>
  <rect x=".5" y=".5" width="${width-1}" height="29" rx="6" fill="#0f172a" stroke="#334155"/>
  <path d="M88 1v28" stroke="#334155"/>
  <circle cx="101" cy="15" r="4" fill="${color}"/>
  <g font-family="DejaVu Sans Mono,monospace" font-size="12">
    <text x="10" y="19" fill="#e2e8f0">EA status:</text>
    <text x="111" y="19" fill="${color}" font-weight="bold">${label}<tspan fill="#cbd5e1" font-weight="normal">${update}</tspan></text>
  </g>
</svg>`;
}
