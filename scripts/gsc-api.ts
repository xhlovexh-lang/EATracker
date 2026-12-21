import { sign } from "node:crypto";
import { z } from "zod";

const tokenUrl = "https://oauth2.googleapis.com/token";
const accountSchema = z.object({ client_email: z.email(), private_key: z.string().min(1) });
const rowSchema = z.object({
  keys: z.array(z.string()),
  clicks: z.number().nonnegative(),
  impressions: z.number().nonnegative(),
  position: z.number().nonnegative(),
});
export type Row = z.infer<typeof rowSchema>;
export type Window = { startDate: string; endDate: string };
export const shiftDay = (date: string, days: number) =>
  new Date(Date.parse(date) + days * 86400000).toISOString().slice(0, 10);

export async function authenticate(raw = process.env.GSC_SERVICE_ACCOUNT_JSON) {
  if (!raw) throw new Error("Missing GSC_SERVICE_ACCOUNT_JSON");
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  let assertion: string;
  try {
    const account = accountSchema.parse(JSON.parse(raw));
    const iat = Math.floor(Date.now() / 1000);
    const claims = {
      iss: account.client_email, aud: tokenUrl, iat, exp: iat + 3600,
      scope: "https://www.googleapis.com/auth/webmasters.readonly",
    };
    const body = encode({ alg: "RS256", typ: "JWT" }) + "." + encode(claims);
    assertion = body + "." + sign("RSA-SHA256", Buffer.from(body), account.private_key).toString("base64url");
  } catch {
    throw new Error("Invalid service account JSON or signing key");
  }
  const response = await fetch(tokenUrl, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(30000),
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  if (!response.ok) throw new Error("Google OAuth failed, HTTP " + response.status);
  return z.object({ access_token: z.string().min(1) }).parse(await response.json()).access_token;
}

export function searchConsole(token: string, site: string) {
  const url = "https://www.googleapis.com/webmasters/v3/sites/" +
    encodeURIComponent(site) + "/searchAnalytics/query";
  const request = async (params: object) => {
    const response = await fetch(url, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(60000),
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({ type: "web", ...params }),
    });
    if (!response.ok) throw new Error("Search Console query failed, HTTP " + response.status);
    return response.json();
  };
  return {
    // Exclude the first incomplete day and everything after it, including today.
    async period(now = new Date()): Promise<Window> {
      const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Los_Angeles" }).format(now);
      const result = await request({
        startDate: shiftDay(today, -28), endDate: today, dimensions: ["date"], dataState: "all",
      });
      const first = result.metadata?.first_incomplete_date ?? result.metadata?.firstIncompleteDate;
      const endDate = shiftDay(first && first < today ? first : today, -1);
      return { startDate: shiftDay(endDate, -27), endDate };
    },
    async rows(period: Window, dimensions: ["page"] | ["query", "page"] | ["page", "country"], rowLimit = 25000) {
      const rows: Row[] = [];
      for (;;) {
        const result = await request({
          ...period, dimensions, dataState: "final", startRow: rows.length, rowLimit,
        });
        const batch = z.array(rowSchema).parse(result.rows ?? []);
        if (batch.some(r => r.keys.length !== dimensions.length)) throw new Error("Unexpected GSC dimensions");
        rows.push(...batch);
        if (batch.length < rowLimit) return rows;
      }
    },
  };
}
