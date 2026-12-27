import type { ExchangeRate } from "@/types/commerce";

export const exchangeRates: ExchangeRate[] = [
  // Fixed reference snapshot. Refresh only from verified, dated data.
  { currency: "USD", rate: 1, updatedAt: "2026-08-28" },
  { currency: "EUR", rate: 0.85889, updatedAt: "2026-08-28" },
  { currency: "GBP", rate: 0.73624, updatedAt: "2026-08-28" },
  { currency: "JPY", rate: 159.68, updatedAt: "2026-08-28" },
  { currency: "KRW", rate: 1374.55, updatedAt: "2026-08-28" },
  { currency: "AED", rate: 3.6725, updatedAt: "2026-08-28" },
];
