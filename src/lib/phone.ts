export function hasDuplicatePhone(
  rows: { id: string; digits: string }[],
  digits: string,
  exceptId?: string,
): boolean {
  if (digits === "") return false;
  return rows.some((row) => row.digits === digits && row.id !== exceptId);
}
