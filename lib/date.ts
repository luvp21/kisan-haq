// Calendar helpers. All report dates are IST calendar dates (YYYY-MM-DD).

const IST_DAY_FORMAT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
});

/** Today's calendar date in India, as YYYY-MM-DD. */
export function todayIst(now: Date): string {
  return IST_DAY_FORMAT.format(now);
}

/** Returns YYYY-MM-DD for a valid calendar date, otherwise null. */
export function makeIso(year: number, month: number, day: number): string | null {
  const iso = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const date = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso) {
    return null;
  }
  return iso;
}

/** Adds whole days to a YYYY-MM-DD date. */
export function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
