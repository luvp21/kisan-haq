// The 72 hour window for reporting a crop loss under PMFBY.
// Times are IST. When the damage time is not an exact HH:MM, the window starts
// at the beginning of the damage day. That gives the earliest possible
// deadline, so the farmer is warned sooner rather than later.

export const WINDOW_HOURS = 72;

const WINDOW_MS = WINDOW_HOURS * 60 * 60 * 1000;
const IST_OFFSET = "+05:30";
const CLOCK_PATTERN = /^\d{2}:\d{2}$/;

export interface DamageWindow {
  start: Date;
  deadline: Date;
  /** False when the start is the beginning of the day, not a known time. */
  timeKnown: boolean;
}

export interface TimeLeft {
  expired: boolean;
  hours: number;
  minutes: number;
}

export function damageWindow(damageDate: string, damageTime: string | null): DamageWindow {
  const clock = damageTime !== null && CLOCK_PATTERN.test(damageTime) ? damageTime : null;
  const start = new Date(`${damageDate}T${clock ?? "00:00"}:00${IST_OFFSET}`);
  return {
    start,
    deadline: new Date(start.getTime() + WINDOW_MS),
    timeKnown: clock !== null,
  };
}

export function timeLeft(deadline: Date, now: Date): TimeLeft {
  const remainingMs = deadline.getTime() - now.getTime();
  if (remainingMs <= 0) {
    return { expired: true, hours: 0, minutes: 0 };
  }
  const totalMinutes = Math.floor(remainingMs / 60000);
  return {
    expired: false,
    hours: Math.floor(totalMinutes / 60),
    minutes: totalMinutes % 60,
  };
}
