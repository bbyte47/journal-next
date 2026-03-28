const DATE_PARAM_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function toDateParam(year: number, month: number, day: number): string {
  return `${year.toString().padStart(4, "0")}-${month.toString().padStart(2, "0")}-${day
    .toString()
    .padStart(2, "0")}`;
}

export function todayDateParam(): string {
  const today = new Date();
  return toDateParam(today.getFullYear(), today.getMonth() + 1, today.getDate());
}

export function parseDateParam(dateParam: string): Date | null {
  if (!DATE_PARAM_PATTERN.test(dateParam)) {
    return null;
  }

  const [yearRaw, monthRaw, dayRaw] = dateParam.split("-");
  const year = Number(yearRaw);
  const month = Number(monthRaw);
  const day = Number(dayRaw);

  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return null;
  }

  return parsed;
}

export function addDaysUtc(date: Date, days: number): Date {
  const next = new Date(date.getTime());
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

export function formatRouteDateUtc(date: Date): string {
  return toDateParam(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

export function formatDisplayDateUtc(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC"
  }).format(date);
}
