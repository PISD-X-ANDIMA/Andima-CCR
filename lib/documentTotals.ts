export function parseNumericCell(value: unknown): number {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0;
  }
  if (typeof value !== "string") return 0;
  const trimmed = value.trim();
  if (!trimmed || trimmed === "-") return 0;

  let normalized = trimmed.replace(/\s+/g, "").replace(/^(?:rp|idr)/i, "");
  if (!/^-?[\d.,]+$/.test(normalized)) return 0;

  // Handle localized separators (e.g. "1.234.567" or "1,234,567.89")
  const hasComma = normalized.includes(",");
  const hasDot = normalized.includes(".");
  if (hasComma && hasDot) {
    if (normalized.lastIndexOf(",") > normalized.lastIndexOf(".")) {
      normalized = normalized.replace(/\./g, "").replace(",", ".");
    } else {
      normalized = normalized.replace(/,/g, "");
    }
  } else if (hasComma) {
    const parts = normalized.split(",");
    normalized = parts.length === 2 && parts[1].length <= 2
      ? normalized.replace(",", ".")
      : normalized.replace(/,/g, "");
  } else if (hasDot) {
    const parts = normalized.split(".");
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      normalized = normalized.replace(/\./g, "");
    }
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function isMonetaryHeader(header: string): boolean {
  const norm = header.trim().toLowerCase().replace(/[_-]+/g, " ");
  return (
    norm.includes("revenue") ||
    norm.includes("cost") ||
    norm.includes("amount") ||
    norm === "sub total" ||
    norm === "vat" ||
    norm === "pph 23" ||
    norm === "others" ||
    norm === "dip iata" ||
    norm === "others dip iata" ||
    norm === "others / dip iata" ||
    norm === "trucking" ||
    norm === "handling" ||
    norm === "storage"
  );
}

export function computeUploadReviewTotals(
  headers: string[],
  rows: Array<{ status: string; values: string[] }>
): Record<number, number | null> {
  const totals: Record<number, number | null> = {};
  headers.forEach((header, index) => {
    if (!isMonetaryHeader(header)) {
      totals[index] = null;
      return;
    }
    let sum = 0;
    for (const row of rows) {
      if (row.status === "ignored") continue;
      sum += parseNumericCell(row.values[index]);
    }
    totals[index] = sum;
  });
  return totals;
}

export function isMonetaryStagingKey(key: string): boolean {
  return (
    key.includes("cost") ||
    key.includes("revenue") ||
    key.includes("amount") ||
    key === "sub_total" ||
    key === "vat" ||
    key === "pph_23" ||
    key === "others" ||
    key === "dip_iata"
  );
}

export function computeStagingRowTotals(
  keys: string[],
  rows: Array<Record<string, unknown>>
): Record<string, number | null> {
  const totals: Record<string, number | null> = {};
  for (const key of keys) {
    if (!isMonetaryStagingKey(key)) {
      totals[key] = null;
      continue;
    }
    let sum = 0;
    for (const row of rows) {
      sum += parseNumericCell(row[key]);
    }
    totals[key] = sum;
  }
  return totals;
}
