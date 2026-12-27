import type { ShareLinkConfig } from "@/lib/types/dashboard.types";
import { PERIODS, type Period } from "@/lib/dashboard-params";

const PERIOD_LABELS: Record<Period, string> = {
  "24h": "Last 24 hours",
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  "90d": "Last 90 days",
};

const rangeFmt = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

// The API reads the range and filters from the saved link, so the URL
// carries only the token.
export function getShareUrl(token: string): string {
  return `${window.location.origin}/shared/${token}`;
}

// Mirrors how the API picks the range for a share link.
export function formatSharePeriod(config: ShareLinkConfig): string {
  if (config.startDate && config.endDate) {
    const start = new Date(config.startDate);
    const end = new Date(config.endDate);
    return start <= end
      ? rangeFmt.formatRange(start, end)
      : `${rangeFmt.format(start)} - ${rangeFmt.format(end)}`;
  }
  const period = PERIODS.find((p) => p === config.period) ?? "24h";
  return PERIOD_LABELS[period];
}
