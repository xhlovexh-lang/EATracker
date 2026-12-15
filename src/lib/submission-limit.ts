// Each form has its own per-process budget on the single VPS.
export function submissionLimit() {
  const attempts = new Map<string, number>();
  let resetAt = 0;
  let count = 0;
  return function rateLimited(req: Request) {
    if (Date.now() >= resetAt) {
      resetAt = Date.now() + 60_000;
      attempts.clear();
      count = 0;
    }
    if (++count > 30) return true;
    const source = req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim();
    if (!source) return false;
    const n = (attempts.get(source) ?? 0) + 1;
    attempts.set(source, n);
    return n > 5;
  };
}
