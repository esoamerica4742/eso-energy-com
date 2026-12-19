export function formatNairaFromKobo(kobo: number | null | undefined): string {
  const value = Number(kobo ?? 0) / 100;
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    minimumFractionDigits: 2,
  }).format(value);
}

export function bpsToPercentLabel(bps: number | null | undefined): string {
  return `${((Number(bps ?? 0) || 0) / 100).toFixed(2)}%`;
}

export function nairaInputToKobo(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return 0;
  const naira = Number(trimmed);
  if (!Number.isFinite(naira) || naira < 0) return null;
  return Math.round(naira * 100);
}

export function koboToNairaInput(kobo: number | null | undefined): string {
  if (kobo == null) return "";
  return (Number(kobo) / 100).toFixed(2);
}
