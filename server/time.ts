const cairo = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Cairo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function parts(at: Date): Record<string, string> {
  return Object.fromEntries(cairo.formatToParts(at).map((p) => [p.type, p.value]));
}

/** The calendar date in Egypt, `YYYY-MM-DD`. */
export function cairoDay(at: Date): string {
  const p = parts(at);
  return `${p.year}-${p.month}-${p.day}`;
}

/** Date and wall-clock time in Egypt, `YYYY-MM-DD HH:MM`. */
export function cairoDateTime(at: Date): string {
  const p = parts(at);
  return `${cairoDay(at)} ${p.hour}:${p.minute}`;
}
