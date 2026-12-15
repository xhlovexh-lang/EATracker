import { describe, it, expect, vi } from "vitest";
import { claimInput, statementInput } from "../lib/developer-claims";
import { POST as report } from "../app/api/report/route";
import { POST as publish } from "../app/api/developer-statement/route";

vi.mock("../db", () => ({ getDb: () => null }));

const claim = {
  kind: "developer_claim", appid: 892970, email: "dev@example.org",
  url: "https://example.org/about", message: "Studio representative",
};
const submission = { appid: claim.appid, statement: "  First\n\nSecond  ", code: "a".repeat(64) };
const post = (body: object) => new Request("https://eatrackers.com/", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
});

describe("developer claims", () => {
  it("requires verifiable contact details, safe URLs and a bounded appid", () => {
    expect(claimInput.parse(claim)).toEqual(claim);
    for (const changes of [
      { url: "bad" }, { url: "javascript:alert(1)" }, { url: "https://name:password@example.org" },
      { email: "" }, { message: "      " }, { appid: 1.5 }, { appid: 2147483648 },
      { status: "verified" }, { roadmapStatement: "unverified" },
    ]) expect(claimInput.safeParse({ ...claim, ...changes }).success).toBe(false);
  });

  it("preserves exact plain text while rejecting blank, oversized and unauthorized submissions", () => {
    expect(statementInput.parse(submission)).toEqual(submission);
    for (const changes of [
      { statement: " \n " }, { statement: "x".repeat(2001) }, { code: "123" },
      { statement: "a\0b" }, { verified: true }, { appid: -1 },
    ]) expect(statementInput.safeParse({ ...submission, ...changes }).success).toBe(false);
  });

  it("does not accept a public approval or expose a working form without persistence", async () => {
    expect((await report(post({ ...claim, status: "verified" }))).status).toBe(400);
    expect((await report(post({ ...claim, url: "not a link" }))).status).toBe(400);
    expect((await report(post(claim))).status).toBe(503);
    expect((await publish(post(submission))).status).toBe(503);
    expect((await publish(post({ ...submission, code: "" }))).status).toBe(400);
  });
});
