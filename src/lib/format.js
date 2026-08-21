const MOSCOW_OFFSET = "+03:00";
const WEEKDAY_OFFSET = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };

function pad2(value) {
  return String(value).padStart(2, "0");
}

export function moscowDateParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Moscow",
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const map = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return {
    weekday: map.weekday,
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
  };
}

export function isoDateFromParts({ year, month, day }) {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function isoDate(date) {
  return isoDateFromParts({
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
  });
}

export function getMondayIso(date = new Date()) {
  const parts = moscowDateParts(date);
  const offset = WEEKDAY_OFFSET[parts.weekday] ?? 0;
  const noonMoscow = Date.parse(`${isoDateFromParts(parts)}T12:00:00${MOSCOW_OFFSET}`);
  return isoDateFromParts(moscowDateParts(new Date(noonMoscow - offset * 86400000)));
}

export function shiftWeekStart(weekStart, dayOffset) {
  const noonMoscow = Date.parse(`${weekStart}T12:00:00${MOSCOW_OFFSET}`);
  return isoDateFromParts(moscowDateParts(new Date(noonMoscow + dayOffset * 86400000)));
}

export function weekDate(weekStart, offset) {
  const noonMoscow = Date.parse(`${weekStart}T12:00:00${MOSCOW_OFFSET}`);
  return new Date(noonMoscow + offset * 86400000);
}

function monthName(date) {
  return new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    timeZone: "Europe/Moscow",
  })
    .format(date)
    .replace(/^\d+\s+/, "")
    .replace(" г.", "");
}

export function formatShortDate(date) {
  return new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "short",
    timeZone: "Europe/Moscow",
  })
    .format(date)
    .replace(" г.", "");
}

export function formatWeekLabel(weekStart) {
  const start = weekDate(weekStart, 0);
  const end = weekDate(weekStart, 6);
  const startParts = moscowDateParts(start);
  const endParts = moscowDateParts(end);
  if (startParts.month === endParts.month && startParts.year === endParts.year) {
    return `${startParts.day} - ${endParts.day} ${monthName(end)}`;
  }
  return `${startParts.day} ${monthName(start)} - ${endParts.day} ${monthName(end)}`;
}

export function formatNumber(value) {
  return new Intl.NumberFormat("ru-RU").format(Math.round(Number(value) || 0));
}

export function formatRate(value) {
  const n = Number(value) || 0;
  return new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: 4,
    minimumFractionDigits: 0,
  }).format(n);
}

export function formatRubles(value) {
  return `${new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0)} ₽`;
}

export function formatDollars(value) {
  return `$${new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0)}`;
}

export function channelIndexLabel(index) {
  return String(index + 1).padStart(2, "0");
}
