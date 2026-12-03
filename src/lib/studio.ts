/**
 * Studio rental helpers shared by the server and the browser: when a weekly
 * slot meets, how many hours it books in a month, and whether two blocks of
 * time overlap. Dates are YYYY-MM-DD, months YYYY-MM, times HH:MM (24 h).
 */

export const RENTER_STATUSES = ["inquiry", "talking", "active", "ended"] as const;
export type RenterStatus = (typeof RENTER_STATUSES)[number];

export const STATUS_LABEL: Record<RenterStatus, string> = {
  inquiry: "New inquiry",
  talking: "Talking",
  active: "Active",
  ended: "Ended",
};

export type WeeklyBlock = {
  weekday: number;
  start_time: string;
  end_time: string;
  /** First day it applies, or "" / null for no limit. */
  starts_on?: string | null;
  /** Last day it applies, or "" / null for no limit. */
  ends_on?: string | null;
  /** A one-time block on this exact day (karate one-off classes). */
  one_off_date?: string | null;
};

export function toMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function blockHours(block: Pick<WeeklyBlock, "start_time" | "end_time">): number {
  return Math.max(0, toMinutes(block.end_time) - toMinutes(block.start_time)) / 60;
}

function weekdayOf(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).getDay();
}

/** Does this block happen on the given day? */
export function meetsOn(block: WeeklyBlock, iso: string): boolean {
  if (block.one_off_date) return block.one_off_date === iso;
  if (weekdayOf(iso) !== block.weekday) return false;
  if (block.starts_on && iso < block.starts_on) return false;
  if (block.ends_on && iso > block.ends_on) return false;
  return true;
}

export function daysInMonth(month: string): string[] {
  const [y, m] = month.split("-").map(Number);
  const count = new Date(y, m, 0).getDate();
  return Array.from({ length: count }, (_, index) => `${month}-${String(index + 1).padStart(2, "0")}`);
}

/** Hours a set of weekly slots books in one month. */
export function hoursInMonth(slots: WeeklyBlock[], month: string): number {
  const days = daysInMonth(month);
  let total = 0;
  for (const slot of slots) {
    const hours = blockHours(slot);
    for (const day of days) if (meetsOn(slot, day)) total += hours;
  }
  return Math.round(total * 100) / 100;
}

/** Same weekday, overlapping times, and date ranges that overlap. */
export function blocksOverlap(a: WeeklyBlock, b: WeeklyBlock): boolean {
  if (a.one_off_date || b.one_off_date) {
    const day = a.one_off_date || b.one_off_date || "";
    if (!meetsOn(a, day) || !meetsOn(b, day)) return false;
  } else {
    if (a.weekday !== b.weekday) return false;
    const aStart = a.starts_on || "0000-01-01";
    const aEnd = a.ends_on || "9999-12-31";
    const bStart = b.starts_on || "0000-01-01";
    const bEnd = b.ends_on || "9999-12-31";
    if (aEnd < bStart || bEnd < aStart) return false;
  }
  return toMinutes(a.start_time) < toMinutes(b.end_time) && toMinutes(b.start_time) < toMinutes(a.end_time);
}

export function monthKeyOf(iso: string): string {
  return iso.slice(0, 7);
}
