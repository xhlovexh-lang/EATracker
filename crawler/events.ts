import type { GameStatusType } from "../src/config/status";
import type { StatusEventKind } from "../src/db/schema";

interface Snapshot {
  status: GameStatusType;
  lastActivityAt: Date | null;
  lastShipAt: Date | null;
}

// A new catalog entry is a baseline. Count at most one change per observation.
export function detectEvent(
  previous: Snapshot | undefined,
  next: Snapshot,
  leftEA: boolean,
  now: Date
): { kind: StatusEventKind; occurredAt: Date } | null {
  if (leftEA) return { kind: "left_ea", occurredAt: now };
  if (!previous || next.status === "left_early_access") return null;

  const advanced = (date: Date | null, old: Date | null) =>
    date !== null && date <= now && (!old || date > old);
  const quiet = previous.status === "stalled" || previous.status === "likely_abandoned";
  if (quiet && (next.status === "active" || next.status === "slowing") &&
      advanced(next.lastActivityAt, previous.lastActivityAt)) {
    return { kind: "revived", occurredAt: now };
  }
  if (next.status === "stalled" && !quiet && previous.status !== "not_enough_data") {
    return { kind: "went_stalled", occurredAt: now };
  }
  // A patch or build can advance while the activity label stays unchanged.
  if (next.lastShipAt && advanced(next.lastShipAt, previous.lastShipAt)) {
    return { kind: "major_update", occurredAt: next.lastShipAt };
  }
  return null;
}
