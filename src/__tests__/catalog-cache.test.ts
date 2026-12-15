import { expect, it, vi } from "vitest";

vi.mock("../db", () => ({ getDb: vi.fn(() => null) }));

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

it("shares a cold read but discards it when the crawler invalidates mid-flight", async () => {
  const { clearCatalogCache, loadCatalog } = await import("../lib/repository");
  clearCatalogCache();
  const first = loadCatalog();
  const second = loadCatalog();
  clearCatalogCache();
  const fresh = loadCatalog();
  expect(await first).toBe(await second);
  expect(await first).not.toBe(await fresh);
  expect(await loadCatalog()).toBe(await fresh);
  clearCatalogCache();
});

it("propagates database failure and retries without caching the offline catalog", async () => {
  const { getDb } = await import("../db");
  const { clearCatalogCache, loadCatalog } = await import("../lib/repository");
  clearCatalogCache();
  vi.mocked(getDb).mockReturnValueOnce({
    select() { throw new Error("db down"); },
  } as unknown as ReturnType<typeof getDb>);
  await expect(loadCatalog()).rejects.toThrow("db down");
  expect((await loadCatalog()).source).toBe("json-fallback");
  clearCatalogCache();
});
