export function toCents(ringgit: number): number | null {
  if (!Number.isFinite(ringgit) || ringgit < 0 || ringgit > 9999) return null;
  return Math.round(ringgit * 100);
}

export function formatRM(cents: number): string {
  const negative = cents < 0;
  const abs = Math.abs(Math.round(cents));
  const ringgit = Math.floor(abs / 100);
  const sen = abs % 100;
  const body = sen === 0 ? String(ringgit) : `${ringgit}.${String(sen).padStart(2, "0")}`;
  return `${negative ? "-" : ""}RM${body}`;
}

export function parseRinggit(raw: string): number | null {
  const trimmed = raw.trim().replace(/,/g, "").replace(/^rm\s*/i, "");
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const cents = toCents(Number(trimmed));
  if (cents === null || cents <= 0) return null;
  return cents;
}
