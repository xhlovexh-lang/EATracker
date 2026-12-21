import { afterEach, expect, it, vi } from "vitest";
import { GET } from "../app/api/health/db/route";
import { ensureSchema } from "../db/migrate";
import { getGameCountFromDb } from "../lib/repository";

vi.mock("../db/migrate", () => ({ ensureSchema: vi.fn() }));
vi.mock("../lib/repository", () => ({ getGameCountFromDb: vi.fn() }));
afterEach(() => vi.unstubAllEnvs());

it("retries bootstrap after failure, shares a successful bootstrap and checks live counts on every probe", async () => {
  vi.stubEnv("DATABASE_URL", "postgresql://example.invalid/test");
  vi.mocked(ensureSchema).mockResolvedValueOnce({ ok: false }).mockResolvedValue({ ok: true });
  vi.mocked(getGameCountFromDb).mockResolvedValue({ ok: true, count: 10, source: "database" });
  expect((await GET()).status).toBe(503);
  const probes = await Promise.all([GET(), GET()]);
  expect(probes.map(r => r.status)).toEqual([200, 200]);
  vi.mocked(getGameCountFromDb).mockResolvedValue({ ok: false, count: null, source: "unavailable" });
  expect((await GET()).status).toBe(503);
  expect(ensureSchema).toHaveBeenCalledTimes(2);
  expect(getGameCountFromDb).toHaveBeenCalledTimes(3);
});
