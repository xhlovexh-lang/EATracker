import { expect, it, vi } from "vitest";

vi.mock("../db", () => ({ getDb: () => null }));

it("invalidates an existing page snapshot from a separate route module instance", async () => {
  const page = await import("../lib/repository");
  const snapshot = await page.loadCatalog();
  expect(await page.loadCatalog()).toBe(snapshot);

  vi.resetModules();
  const handler = await import("../lib/repository");
  handler.clearCatalogCache();
  expect(await page.loadCatalog()).not.toBe(snapshot);
  page.clearCatalogCache();
});
