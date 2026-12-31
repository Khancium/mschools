import { AppError } from "../../utils/errors.js";

const HOUR_MS = 3_600_000;

/** Limits the cost that one user can cause. Counted separately by each backend process. */
export function createUsageLimit(perHour: number, now = Date.now) {
  const uses = new Map<string, number[]>();
  return (userId: string) => {
    const since = now() - HOUR_MS;
    for (const [id, times] of uses) if (times.at(-1)! <= since) uses.delete(id);
    const recent = (uses.get(userId) ?? []).filter((time) => time > since);
    if (recent.length >= perHour) {
      throw new AppError(
        429,
        "AI_LIMIT_REACHED",
        "You have used AI assistance often in the last hour. Try again later",
      );
    }
    uses.set(userId, [...recent, now()]);
  };
}
