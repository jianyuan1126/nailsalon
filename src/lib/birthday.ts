export const BIRTHDAY_WINDOW_DAYS = 30;

function isLeap(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function clampDay(month: number, day: number, year: number): number {
  if (month === 2 && day === 29 && !isLeap(year)) return 28;
  return day;
}

export function daysUntilBirthday(month: number, day: number, todayISO: string): number {
  const [year, monthIndex, date] = todayISO.split("-").map(Number);
  const today = Date.UTC(year, monthIndex - 1, date);
  let target = Date.UTC(year, month - 1, clampDay(month, day, year));
  if (target < today) {
    target = Date.UTC(year + 1, month - 1, clampDay(month, day, year + 1));
  }
  return Math.round((target - today) / 86_400_000);
}

export function shouldNotifyBirthday(month: number, day: number, todayISO: string): boolean {
  return daysUntilBirthday(month, day, todayISO) <= BIRTHDAY_WINDOW_DAYS;
}
