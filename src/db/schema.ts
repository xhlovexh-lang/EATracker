import {
  pgTable,
  integer,
  text,
  boolean,
  date,
  timestamp,
  jsonb,
  serial,
  primaryKey,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import type { GameStatusType } from "../config/status";

export interface StatusReason {
  code:
    | "left_ea"
    | "no_data"
    | "recent_ship"
    | "recent_dev_post"
    | "post_only_no_ship_over_1y"
    | "activity_slowing"
    | "activity_stalled"
    | "no_activity_over_1y"
    | "external_updates_verified"
    | "missing_build_signal"
    | "post_1_0_updates";
  label: string;
  value?: number;
  date?: string;
}

export const games = pgTable(
  "games",
  {
    appid: integer("appid").primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").unique().notNull(),
    type: text("type").default("game"),
    isFree: boolean("is_free").default(false),
    priceCents: integer("price_cents"),
    currency: text("currency").default("USD"),
    developers: text("developers").array().default([]),
    publishers: text("publishers").array().default([]),
    genres: text("genres").array().default([]),
    tags: text("tags").array().default([]),
    headerImage: text("header_image"),
    shortDescription: text("short_description"),
    isEarlyAccess: boolean("is_early_access").notNull().default(true),
    eaStartDate: date("ea_start_date"),
    leftEaAt: date("left_ea_at"),
    releaseDateRaw: text("release_date_raw"),
    comingSoon: boolean("coming_soon").default(false),
    reviewScoreDesc: text("review_score_desc"),
    reviewPercentPositive: integer("review_percent_positive"),
    reviewsCheckedAt: timestamp("reviews_checked_at", { withTimezone: true }),
    // Estimated from the rounded Steam percentage for GetItems results.
    totalPositive: integer("total_positive").default(0),
    totalNegative: integer("total_negative").default(0),
    totalReviews: integer("total_reviews").default(0),
    adult: boolean("adult").default(false),
    delisted: boolean("delisted").default(false),
    externalUpdatesUrl: text("external_updates_url"),
    ccu: integer("ccu").default(0),
    /** Live concurrent players from ISteamUserStats/GetNumberOfCurrentPlayers (no API key). */
    currentPlayers: integer("current_players"),
    currentPlayersCheckedAt: timestamp("current_players_checked_at", {
      withTimezone: true,
    }),
    /**
     * Developer-stated Early Access duration / 1.0 timing parsed from the
     * Steam store page Early Access section (best-effort; may be null).
     */
    plannedEaEndDate: date("planned_ea_end_date"),
    plannedEaDurationText: text("planned_ea_duration_text"),
    planned10TimingText: text("planned_10_timing_text"),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).defaultNow(),
    storeCheckedAt: timestamp("store_checked_at", { withTimezone: true }),
    newsCheckedAt: timestamp("news_checked_at", { withTimezone: true }),
    buildCheckedAt: timestamp("build_checked_at", { withTimezone: true }),
  },
  (table) => [
    index("games_slug_idx").on(table.slug),
    index("games_is_ea_idx").on(table.isEarlyAccess),
    index("games_planned_ea_end_idx").on(table.plannedEaEndDate),
    index("games_left_ea_idx").on(table.leftEaAt),
  ]
);

export const newsItems = pgTable(
  "news_items",
  {
    gid: text("gid").primaryKey(),
    appid: integer("appid")
      .notNull()
      .references(() => games.appid, { onDelete: "cascade" }),
    title: text("title").notNull(),
    url: text("url").notNull(),
    date: timestamp("date", { withTimezone: true }).notNull(),
    feedname: text("feedname").notNull(),
    feedType: integer("feed_type").notNull(),
    tags: text("tags").array().default([]),
    isPatch: boolean("is_patch").default(false).notNull(),
    isPatchHeuristic: boolean("is_patch_heuristic").default(false).notNull(),
    excerpt: text("excerpt"),
  },
  (table) => [
    index("news_appid_date_idx").on(table.appid, table.date),
  ]
);

export const builds = pgTable(
  "builds",
  {
    appid: integer("appid")
      .notNull()
      .references(() => games.appid, { onDelete: "cascade" }),
    buildid: text("buildid").notNull(),
    timeUpdated: timestamp("time_updated", { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.appid, table.buildid] }),
    index("builds_appid_time_idx").on(table.appid, table.timeUpdated),
  ]
);

export const gameStatus = pgTable(
  "game_status",
  {
    appid: integer("appid")
      .primaryKey()
      .references(() => games.appid, { onDelete: "cascade" }),
    status: text("status").$type<GameStatusType>().notNull(),
    activityScore: integer("activity_score").notNull().default(0),
    lastPatchAt: timestamp("last_patch_at", { withTimezone: true }),
    lastPatchHeuristicAt: timestamp("last_patch_heuristic_at", { withTimezone: true }),
    lastDevPostAt: timestamp("last_dev_post_at", { withTimezone: true }),
    lastBuildAt: timestamp("last_build_at", { withTimezone: true }),
    lastActivityAt: timestamp("last_activity_at", { withTimezone: true }),
    lastShipAt: timestamp("last_ship_at", { withTimezone: true }),
    posts12m: integer("posts_12m").notNull().default(0),
    patches12m: integer("patches_12m").notNull().default(0),
    post10Patches: integer("post_10_patches").notNull().default(0),
    eaDurationDays: integer("ea_duration_days"),
    reasons: jsonb("reasons").$type<StatusReason[]>().notNull().default([]),
    indexable: boolean("indexable").notNull().default(false),
    statusChangedAt: timestamp("status_changed_at", { withTimezone: true }).defaultNow(),
    computedAt: timestamp("computed_at", { withTimezone: true }).defaultNow(),
  },
  (table) => [
    index("game_status_status_idx").on(table.status),
    index("game_status_score_idx").on(table.activityScore),
    index("game_status_indexable_idx").on(table.indexable),
  ]
);

export type StatusEventKind = "left_ea" | "went_stalled" | "revived" | "major_update" | "delisted";

export const statusEvents = pgTable(
  "status_events",
  {
    id: serial("id").primaryKey(),
    appid: integer("appid").notNull().references(() => games.appid, { onDelete: "cascade" }),
    kind: text("kind").$type<StatusEventKind>().notNull(),
    fromStatus: text("from_status").$type<GameStatusType>(),
    toStatus: text("to_status").$type<GameStatusType>(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("status_events_time_idx").on(t.occurredAt.desc()),
    index("status_events_app_time_idx").on(t.appid, t.occurredAt.desc()),
  ]
);

export const slugHistory = pgTable("slug_history", {
  oldSlug: text("old_slug").primaryKey(),
  appid: integer("appid")
    .notNull()
    .references(() => games.appid, { onDelete: "cascade" }),
});

export const crawlState = pgTable("crawl_state", {
  job: text("job").primaryKey(),
  cursor: text("cursor"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
});

export const crawlRuns = pgTable("crawl_runs", {
  id: serial("id").primaryKey(),
  job: text("job").notNull(),
  startedAt: timestamp("started_at", { withTimezone: true }).defaultNow(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  ok: integer("ok").notNull().default(0),
  failed: integer("failed").notNull().default(0),
  notes: text("notes"),
});

export const reports = pgTable("reports", {
  id: serial("id").primaryKey(),
  appid: integer("appid").notNull(),
  kind: text("kind").notNull(), // "developer_claim" | "external_roadmap" | "incorrect_date" | "left_ea" | "other"
  url: text("url"),
  message: text("message").notNull(),
  email: text("email"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  status: text("status").notNull().default("pending"), // pending | verified | dismissed | revoked
  // Private verification materials stay separate from the only public fields below.
  claimVerifiedAt: timestamp("claim_verified_at", { withTimezone: true }),
  claimCodeHash: text("claim_code_hash"),
  claimCodeExpiresAt: timestamp("claim_code_expires_at", { withTimezone: true }),
  roadmapStatement: text("roadmap_statement"),
  statementAt: timestamp("statement_at", { withTimezone: true }),
}, (t) => [
  uniqueIndex("reports_verified_developer").on(t.appid)
    .where(sql`${t.kind} = 'developer_claim' AND ${t.status} = 'verified'`),
  uniqueIndex("reports_pending_developer").on(t.appid, t.email)
    .where(sql`${t.kind} = 'developer_claim' AND ${t.status} = 'pending'`),
]);

// Stable IDs allow per-game follows to be added without changing the subscription.
export const subscribers = pgTable("subscribers", {
  source: text("source").notNull().default("weekly"),
  sourceAppid: integer("source_appid"),
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  confirmationHash: text("confirmation_hash").unique(),
  requestedAt: timestamp("requested_at", { withTimezone: true }).notNull().defaultNow(),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
  unsubscribeToken: text("unsubscribe_token").notNull().unique(),
  lastSentWeek: text("last_sent_week"),
});

export const subscriberFollows = pgTable("subscriber_follows", {
  subscriberId: integer("subscriber_id").notNull().references(() => subscribers.id, { onDelete: "cascade" }),
  appid: integer("appid").notNull().references(() => games.appid, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.subscriberId, t.appid] })]);

// Weekly unsubscribe deletes the subscriber row, so game consent has its own lifecycle.
export const gameAlerts = pgTable("game_alerts", {
  id: serial("id").primaryKey(),
  appid: integer("appid").notNull().references(() => games.appid, { onDelete: "cascade" }),
  email: text("email").notNull(),
  confirmationHash: text("confirmation_hash").unique(),
  requestedAt: timestamp("requested_at", { withTimezone: true }).notNull().defaultNow(),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
  unsubscribeToken: text("unsubscribe_token").notNull().unique(),
  baseline: text("baseline"),
  cursorAt: timestamp("cursor_at", { withTimezone: true }),
}, t => [uniqueIndex("game_alert_recipient").on(t.appid, t.email)]);

export const alertDeliveries = pgTable("alert_deliveries", {
  alertId: integer("alert_id").notNull().references(() => gameAlerts.id, { onDelete: "cascade" }),
  buildid: text("buildid").notNull(),
  sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.alertId, t.buildid] })]);

export const creatorInquiries = pgTable("creator_inquiries", {
  id: serial("id").primaryKey(),
  email: text("email").notNull(),
  channel: text("channel").notNull(),
  topics: text("topics").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const consentEvents = pgTable("consent_events", {
  id: serial("id").primaryKey(),
  event: text("event").notNull(),
  appid: integer("appid"),
  source: text("source").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
