// All amounts in the DB are stored as integer cents to avoid float math.
// Negative cents = credit / payment / refund.

export function dollarsToCents(dollars: number): number {
  return Math.round(dollars * 100);
}

export function centsToDollars(cents: number): number {
  return cents / 100;
}

export function parseAmountToCents(input: string): number {
  // Accepts "$1,234.56", "1234.56", "-$1,234.56", "(1,234.56)" (paren = negative)
  const s = input.trim();
  const isParenNegative = s.startsWith("(") && s.endsWith(")");
  const cleaned = s.replace(/[(),$\s]/g, "");
  const n = Number(cleaned);
  if (!Number.isFinite(n)) {
    throw new Error(`Cannot parse amount: ${input}`);
  }
  return Math.round((isParenNegative ? -n : n) * 100);
}

const usdFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

export function formatCents(cents: number): string {
  return usdFormatter.format(centsToDollars(cents));
}
