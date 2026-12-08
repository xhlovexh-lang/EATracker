import { describe, it, expect } from "vitest";
import {
  getAdjustedStatusLabel,
  getAllGames,
  getDeveloperStatement,
  getLastUpdateAt,
} from "../lib/catalog";
import { buildGameFaqItems, buildGameSeoMeta } from "../lib/seo";
import { formatDurationDays } from "../lib/status-engine";

describe("developer statement fairness + last update", () => {
  it("uses the verbatim Long Drive quote without engine-rewrite claims", () => {
    const longDrive = getAllGames().find((g) => g.appid === 1017180);
    expect(longDrive).toBeTruthy();
    const statement = getDeveloperStatement(longDrive!);
    expect(statement).toBeTruthy();
    expect(statement!.quote).toBe("Game Abandoned? No.");
    expect(statement!.stance).toBe("not_abandoned");
    expect(JSON.stringify(statement)).not.toMatch(/engine rewrite/i);

    const adjusted = getAdjustedStatusLabel(longDrive!);
    expect(adjusted.label).toMatch(/Stalled — developer says not abandoned/i);
    expect(adjusted.titleShortLabel).toBe("Stalled");
    expect(adjusted.activityScoreNote).toMatch(/public Steam updates only/i);

    const meta = buildGameSeoMeta(longDrive!);
    expect(meta.title).toMatch(/\(Stalled\)/);
    expect(meta.title.length).toBeLessThanOrEqual(60);

    const faq = buildGameFaqItems(longDrive!)[0]!;
    expect(faq.answer).toContain('the developer said "Game Abandoned? No."');
    expect(faq.answer).toContain("Our status only measures public Steam activity");
    expect(faq.answer).not.toMatch(/engine rewrite/i);
  });

  it("surfaces verified Tiny Rogues and Blood Trail Steam statements", () => {
    const tinyRogues = getAllGames().find((g) => g.appid === 2088570);
    const bloodTrail = getAllGames().find((g) => g.appid === 1032430);
    expect(tinyRogues).toBeTruthy();
    expect(bloodTrail).toBeTruthy();

    const tinyStmt = getDeveloperStatement(tinyRogues!);
    expect(tinyStmt?.stance).toBe("not_abandoned");
    expect(tinyStmt?.quote).toContain("still in development");

    const bloodStmt = getDeveloperStatement(bloodTrail!);
    expect(bloodStmt?.stance).toBe("not_abandoned");
    expect(bloodStmt?.quote).toContain("more alive than ever");
  });

  it("uses a single lastShipAt last-update date for Lethal Company everywhere", () => {
    const lethal = getAllGames().find((g) => g.appid === 1966720);
    expect(lethal).toBeTruthy();
    const lastUpdate = getLastUpdateAt(lethal!);
    expect(lastUpdate).toBe(lethal!.lastShipAt);

    const meta = buildGameSeoMeta(lethal!);
    const faq = buildGameFaqItems(lethal!).find((f) =>
      f.question.includes("last updated")
    )!;
    expect(meta.description).toContain("Last update:");
    expect(meta.description).toContain("Last developer post:");
    // Dev post date must not replace last update in the title's Last Update slot
    if (lethal!.lastDevPostAt && lethal!.lastShipAt) {
      const shipMonth = lethal!.lastShipAt.slice(0, 7);
      const postMonth = lethal!.lastDevPostAt.slice(0, 7);
      if (shipMonth !== postMonth) {
        expect(faq.answer).toContain(
          new Date(lethal!.lastShipAt).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
            timeZone: "UTC",
          })
        );
      }
    }
  });

  it("formats 1094 days as 3 years (no 2 years 12 months)", () => {
    expect(formatDurationDays(1094)).toBe("3 years");
  });

  it("includes KSP2 intro FAQs without prices or takeover claims", () => {
    const ksp2 = getAllGames().find((g) => g.appid === 954850);
    expect(ksp2).toBeTruthy();
    expect(ksp2!.slug).toBe("kerbal-space-program-2");
    const faqs = buildGameFaqItems(ksp2!);
    expect(faqs.some((f) => f.question.includes("still being developed"))).toBe(true);
    expect(faqs.some((f) => f.question.includes("KSP2 or KSP1"))).toBe(true);
    const blob = JSON.stringify(faqs);
    expect(blob).not.toMatch(/\$\d/);
    expect(blob).not.toMatch(/takeover|new owner|acquired/i);
  });

  it("adds Baldi's Basics Plus still-in-EA / finish FAQs from catalog fields", () => {
    const baldi = getAllGames().find((g) => g.appid === 1275890);
    expect(baldi).toBeTruthy();
    expect(baldi!.slug).toBe("baldi-s-basics-plus");
    const faqs = buildGameFaqItems(baldi!);
    expect(
      faqs.some((f) => f.question === "Is Baldi's Basics Plus still in Early Access?")
    ).toBe(true);
    expect(
      faqs.some((f) => f.question === "When will Baldi's Basics Plus be finished?")
    ).toBe(true);
    const still = faqs.find(
      (f) => f.question === "Is Baldi's Basics Plus still in Early Access?"
    )!;
    expect(still.answer.toLowerCase()).toContain("early access");
  });

  it("adds Fraymakers dead-game intent FAQ from catalog fields", () => {
    const fray = getAllGames().find((g) => g.appid === 1420350);
    expect(fray).toBeTruthy();
    expect(fray!.slug).toBe("fraymakers");
    const faqs = buildGameFaqItems(fray!);
    const dead = faqs.find((f) => f.question === "Is Fraymakers dead?");
    expect(dead).toBeTruthy();
    expect(dead!.answer.toLowerCase()).not.toContain("is dead");
    expect(dead!.answer).toMatch(/Early Access|left Steam Early Access/i);
  });
});
