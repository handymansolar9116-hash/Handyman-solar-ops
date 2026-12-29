export function formatMyr(value: number, compact = false): string {
  if (compact) {
    const abs = Math.abs(value);
    if (abs >= 1_000_000) {
      return `RM${(value / 1_000_000).toFixed(abs >= 10_000_000 ? 1 : 2)}M`;
    }
    if (abs >= 1_000) {
      return `RM${(value / 1_000).toFixed(abs >= 10_000 ? 0 : 1)}k`;
    }
  }
  return new Intl.NumberFormat("en-MY", {
    style: "currency",
    currency: "MYR",
    currencyDisplay: "narrowSymbol",
    maximumFractionDigits: 0,
  })
    .format(value)
    .replace("MYR", "RM")
    .replace("RM", "RM");
}

export function formatKwp(value: number): string {
  if (value >= 1000) {
    return `${(value / 1000).toFixed(value >= 10_000 ? 1 : 2)} MWp`;
  }
  return `${value.toLocaleString("en-MY", { maximumFractionDigits: 1 })} kWp`;
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-MY", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-MY", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export function isOverdue(value: string | null | undefined, now = new Date()): boolean {
  if (!value) return false;
  return new Date(value).getTime() < now.getTime();
}

export function pct(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return Math.min(100, Math.round((part / whole) * 1000) / 10);
}

export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}
