import type { ReactNode } from "react";
import { ImageResponse } from "next/og";
import { notFound } from "next/navigation";
import { CANONICAL_HOST } from "../config/site";
import type { GameRecord } from "./catalog";
import type { Collection } from "./collections";
import { feeds, weeklyKinds, type Feed } from "./event-index";
import { loadEvents, weeklyReport } from "./event-repository";
import { shareStatus } from "./share-status";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
const mint = "#5ee9bd";
const muted = "#a6b8d0";
const weekColors = { left_ea: "#7dd3fc", went_stalled: "#fbbf24", revived: mint };

function shorten(text: string, max: number) {
  // Reserve two columns for wide characters so names fit the fixed canvas.
  let width = 0;
  let result = "";
  for (const char of text) {
    width += /[\u2e80-\uffff]/u.test(char) ? 2 : 1;
    if (width > max) return result.trimEnd() + "…";
    result += char;
  }
  return result;
}

function frame(category: string, heading: string, body: ReactNode) {
  const title = shorten(heading, 72);
  const length = title.replace(/[^\x00-\xff]/g, "WW").length;
  const fontSize = length <= 21 ? 86 : length <= 30 ? 64 : length <= 54 ? 55 : 43;
  return new ImageResponse(
    <div style={{
      display: "flex", flexDirection: "column", width: "100%", height: "100%",
      backgroundImage: "linear-gradient(116deg, #080f20 36%, #0c2430 100%)",
      color: "#f8fafc", padding: "44px 60px",
    }}>
      <div style={{ display: "flex", alignItems: "center", height: 52 }}>
        <svg width="52" height="52" viewBox="0 0 52 52">
          <rect width="52" height="52" rx="14" fill="#104338" />
          <path d="M7 27h10l6-15 7 28 5-13h10" stroke={mint} strokeWidth="4" fill="none" strokeLinejoin="round" strokeLinecap="round" />
        </svg>
        <div style={{ display: "flex", marginLeft: 16, fontSize: 36, fontWeight: 700, letterSpacing: -1 }}>EA<span style={{ color: mint }}>Tracker</span></div>
        <div style={{ marginLeft: 26, paddingLeft: 26, borderLeft: "2px solid #36505b", color: muted, fontSize: 21, letterSpacing: 2 }}>{category.toUpperCase()}</div>
        <div style={{ marginLeft: "auto", fontSize: 26, color: mint }}>{CANONICAL_HOST}</div>
      </div>
      <div style={{ display: "flex", flexGrow: 1, alignItems: "center", fontSize, fontWeight: 700, lineHeight: 1.08, letterSpacing: -1.8, wordBreak: "break-word" }}>{title}</div>
      {body}
    </div>,
    { ...size, headers: { "Cache-Control": "public, max-age=3600, s-maxage=3600" } },
  );
}

export function gameCard(game: GameRecord) {
  const { color, label, days } = shareStatus(game);
  const months = game.monthlyTimeline.slice(-12);
  const total = months.reduce((sum, m) => sum + m.patches, 0);
  const peak = Math.max(1, ...months.map(m => m.patches));
  const update = days === null ? "No public update recorded" :
    `Last update ${days} ${days === 1 ? "day" : "days"} ago`;
  return frame("Steam activity", game.name,
    <div style={{ display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", alignItems: "center", marginBottom: 36 }}>
        <div style={{ display: "flex", alignItems: "center", padding: "10px 22px", borderRadius: 16, background: "#0b1626", border: "2px solid " + color, color, fontSize: 36, fontWeight: 700 }}>
          <div style={{ width: 15, height: 15, borderRadius: 10, background: color, marginRight: 15 }} />
          {label}
        </div>
        <div style={{ marginLeft: 30, color: "#e0e9f4", fontSize: 32 }}>{update}</div>
      </div>
      <div style={{ display: "flex", borderTop: "1px solid #38505e", paddingTop: 22, alignItems: "center", justifyContent: "space-between", fontSize: 23, color: muted }}>
        <div>MONTHLY STEAM PATCHES</div>
        <div style={{ display: "flex" }}>{`${total} ${total === 1 ? "patch" : "patches"} in 12 months`}</div>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 12 }}>
        {months.map(m => (
          <div key={m.month} style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", width: 72, height: 137 }}>
            {m.patches > 0 && <div style={{ display: "flex", fontSize: 20, color: mint, marginBottom: 4 }}>{String(m.patches)}</div>}
            <div style={{ width: 62, height: m.patches ? Math.max(8, Math.round(72 * m.patches / peak)) : 3, borderRadius: 5, background: m.patches ? mint : "#3a5369" }} />
            <div style={{ marginTop: 9, fontSize: 20, color: muted }}>{m.label.slice(0, 3)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function listCard(title: string, games: GameRecord[], category = "Steam collection") {
  const names = games.slice(0, 3);
  return frame(category, title,
    <div style={{ display: "flex", height: 250, alignItems: "center", borderTop: "1px solid #38505e", paddingTop: 20 }}>
      <div style={{ display: "flex", flexDirection: "column", width: 350 }}>
        <div style={{ fontSize: 98, color: mint, fontWeight: 700 }}>{games.length.toLocaleString("en-US")}</div>
        <div style={{ fontSize: 30, color: muted }}>{games.length === 1 ? "game" : "games"}</div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", borderLeft: "2px solid #38505e", paddingLeft: 38 }}>
        {names.map(g => (
          <div key={g.appid} style={{ display: "flex", alignItems: "center", height: 62, fontSize: 30 }}>
            <div style={{ width: 12, height: 12, borderRadius: 8, background: shareStatus(g).color, marginRight: 18 }} />
            {shorten(g.name, 30)}
          </div>
        ))}
        {!names.length && <div style={{ color: muted, fontSize: 32 }}>No matching games recorded</div>}
      </div>
    </div>
  );
}

export function collectionCard(item?: Collection) {
  if (!item?.games.length) notFound();
  return listCard(item.title, item.games);
}

export async function feedCard(key: Feed) {
  const { recent } = await loadEvents();
  const { title, days } = feeds[key];
  return listCard(title, [...recent[key].values()].map(e => e.game), `Past ${days} days`);
}

export async function weekCard(requested?: string) {
  const { current, week, range, entries } = await weeklyReport(requested);
  return frame(week, week === current ? "This week in Early Access" : "Early Access weekly recap",
    <div style={{ display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", color: muted, fontSize: 30, marginBottom: 36 }}>{range} UTC</div>
      <div style={{ display: "flex", justifyContent: "space-between" }}>
        {weeklyKinds.map(kind => (
          <div key={kind} style={{ display: "flex", flexDirection: "column", width: 340, paddingTop: 14, paddingBottom: 16, borderTop: "3px solid #38505e" }}>
            <div style={{ display: "flex", fontSize: 90, fontWeight: 700, color: weekColors[kind] }}>
              {String(entries.filter(e => e.kind === kind).length)}
            </div>
            <div style={{ fontSize: 29 }}>{feeds[kind].label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
